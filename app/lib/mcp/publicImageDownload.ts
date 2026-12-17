import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";

const blockedAddresses = new BlockList();
const specialIPv4 = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const;
for (const [address, prefix] of specialIPv4) blockedAddresses.addSubnet(address, prefix);
blockedAddresses.addSubnet("2001::", 23, "ipv6");
blockedAddresses.addSubnet("2001:db8::", 32, "ipv6");
blockedAddresses.addSubnet("2002::", 16, "ipv6");
blockedAddresses.addSubnet("3fff::", 20, "ipv6");

const globalIPv6 = new BlockList();
globalIPv6.addSubnet("2000::", 3, "ipv6");

function isPublicAddress(address: string, family: number) {
  if (family === 4) return !blockedAddresses.check(address);
  return family === 6 && globalIPv6.check(address, "ipv6") && !blockedAddresses.check(address, "ipv6");
}

export function fetchPublicImage(url: URL, signal: AbortSignal): Promise<Response> {
  if (url.protocol !== "https:" || url.port || url.username || url.password || isIP(url.hostname.replace(/^\[|\]$/g, ""))) {
    throw new Error("Provide a public HTTPS image URL with a hostname and no credentials or custom port.");
  }

  return new Promise((resolve, reject) => {
    const request = get(url, {
      agent: false,
      signal,
      // Validate the addresses used for the connection while preserving the URL's TLS hostname.
      lookup(hostname, options, callback) {
        void lookup(hostname, { all: true }).then((addresses) => {
          const first = addresses[0];
          if (!first || addresses.some(({ address, family }) => !isPublicAddress(address, family))) {
            callback(new Error("The image URL must resolve to a public host."), "");
            return;
          }
          if (options.all) callback(null, addresses);
          else callback(null, first.address, first.family);
        }, (error: NodeJS.ErrnoException) => callback(error, ""));
      },
    }, (response) => {
      const status = response.statusCode ?? 502;
      if (status < 200 || status >= 300 || status === 204 || status === 205) {
        response.destroy();
        reject(new Error(`Image download failed (HTTP ${status}). Use a direct image URL.`));
        return;
      }
      const body = Readable.toWeb(response) as ReadableStream<Uint8Array>;
      const headers = new Headers();
      if (response.headers["content-length"]) headers.set("content-length", response.headers["content-length"]);
      resolve(new Response(body, { headers }));
    });
    request.once("error", reject);
  });
}
