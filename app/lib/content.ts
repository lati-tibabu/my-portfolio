import { createClient } from "@supabase/supabase-js";
import {
  type BlogPost,
  type Certification,
  type DevJourneyItem,
  type DevJourneyLink,
  type GraphicItem,
  type HeroContent,
  type HeroLayout,
  type MarketplaceItem,
  type StatItem,
  type Testimonial,
} from "../data/cms";

type GraphicsRow = {
  slug: string;
  title: string;
  description: string;
  category: string;
  image_url: string;
  published_at: string;
  details_html: string;
  author_name: string;
  created_at: string;
};

type MarketplaceRow = {
  slug: string;
  name: string;
  description: string;
  price: string;
  category: string;
  cover_image_url: string;
  published_at: string;
  details_html: string;
  version: string;
  license: string;
  technical_name: string;
  website: string;
  compatibility: string | null;
  warning: string | null;
  live_preview: string | null;
  support_url: string | null;
  contact_email: string | null;
  link: string;
  downloads: string | null;
  upgrade_url: string | null;
  highlights: string[] | string | null;
  screenshots: string[] | string | null;
  page_mode?: string | null;
  custom_html?: string | null;
  show_site_chrome?: boolean | null;
  is_draft?: boolean | null;
  author_name: string;
  created_at: string;
  is_featured?: boolean;
  featured_order?: number | null;
};

type BlogRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover_image_url: string;
  published_at: string;
  tags: string[] | string | null;
  details_html: string;
  content_format: "html" | "md";
  is_draft: boolean;
  view_count?: number | string | null;
  author_name: string;
  created_at: string;
};

type TestimonialRow = {
  id: string;
  name: string;
  role: string | null;
  photo_url: string | null;
  quote_md: string;
  is_published: boolean;
  created_at: string;
};

type DevJourneyRow = {
  id: string;
  title: string;
  description: string;
  links: DevJourneyLink[] | string | null;
  is_featured?: boolean;
  sort_order: number;
  created_at: string;
};

type CertificationRow = {
  id: string;
  title: string;
  issuer: string | null;
  url: string | null;
  issued_at: string | null;
  sort_order: number;
  created_at: string;
};

type StatsRow = {
  id: string;
  label: string;
  value: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

type HeroRow = {
  id: string;
  eyebrow: string;
  headline: string;
  body_md: string;
  cta1_label: string | null;
  cta1_href: string | null;
  cta2_label: string | null;
  cta2_href: string | null;
  cta3_label: string | null;
  cta3_href: string | null;
  image_enabled: boolean;
  image_url: string | null;
  image_alt: string | null;
  layout: HeroLayout;
  availability_label: string | null;
  availability_value: string | null;
  updated_at: string;
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const DEFAULT_COVER_IMAGE = "https://placehold.co/600x400@2x.png";

const createReadClient = () => {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false },
  });
};

const normalizeArray = (value: string[] | string | null | undefined) => {
  if (!value) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return value;
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

const normalizeImageUrl = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : DEFAULT_COVER_IMAGE;
};

const normalizeLinks = (value: DevJourneyLink[] | string | null | undefined): DevJourneyLink[] => {
  if (!value) {
    return [];
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (Array.isArray(parsed)) {
        return normalizeLinks(parsed as DevJourneyLink[]);
      }
    } catch {
      return [];
    }
    return [];
  }

  return value
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      const url = String((entry as DevJourneyLink).url ?? "").trim();
      if (!url) {
        return null;
      }
      const label = String((entry as DevJourneyLink).label ?? "").trim();
      return { url, ...(label ? { label } : {}) };
    })
    .filter((entry): entry is DevJourneyLink => entry !== null);
};

export async function loadGraphicsItems(): Promise<GraphicItem[]> {
  const client = createReadClient();
  if (!client) {
    return [];
  }

  const { data, error } = await client
    .from("graphics_items")
    .select(
      "slug,title,description,category,image_url,published_at,details_html,author_name,created_at",
    )
    .order("published_at", { ascending: false });

  if (error || !data?.length) {
    return [];
  }

  return (data as GraphicsRow[]).map((row) => ({
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    image: normalizeImageUrl(row.image_url),
    publishedAt: row.published_at,
    detailsHtml: row.details_html,
    authorName: row.author_name || "latitibabu",
    createdAt: row.created_at,
  }));
}

export async function loadMarketplaceItems(): Promise<MarketplaceItem[]> {
  const client = createReadClient();
  if (!client) {
    return [];
  }

  let { data, error } = await client
    .from("marketplace_items")
    .select("*")
    .eq("is_draft", false)
    .order("published_at", { ascending: false });

  // Fall back gracefully if the is_draft migration has not been applied yet.
  if (error) {
    const fallback = await client
      .from("marketplace_items")
      .select("*")
      .order("published_at", { ascending: false });
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error || !data?.length) {
    return [];
  }

  return (data as MarketplaceRow[]).map((row) => ({
    slug: row.slug,
    name: row.name,
    description: row.description,
    price: row.price,
    category: row.category,
    coverImage: normalizeImageUrl(row.cover_image_url),
    publishedAt: row.published_at,
    detailsHtml: row.details_html,
    version: row.version,
    license: row.license,
    technicalName: row.technical_name,
    website: row.website,
    compatibility: row.compatibility ?? undefined,
    warning: row.warning ?? undefined,
    livePreview: row.live_preview ?? undefined,
    supportUrl: row.support_url ?? undefined,
    contactEmail: row.contact_email ?? undefined,
    link: row.link,
    downloads: row.downloads ?? undefined,
    upgradeUrl: row.upgrade_url ?? undefined,
    highlights: normalizeArray(row.highlights),
    screenshots: normalizeArray(row.screenshots),
    pageMode: row.page_mode === "html" && row.custom_html?.trim() ? "html" : "structured",
    customHtml: row.custom_html ?? undefined,
    showSiteChrome: row.show_site_chrome !== false,
    isDraft: Boolean(row.is_draft),
    authorName: row.author_name || "latitibabu",
    createdAt: row.created_at,
    isFeatured: Boolean(row.is_featured),
    featuredOrder: row.featured_order ?? undefined,
  }));
}

const mapBlogRow = (row: BlogRow): BlogPost => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  excerpt: row.excerpt,
  coverImage: normalizeImageUrl(row.cover_image_url),
  publishedAt: row.published_at,
  tags: normalizeArray(row.tags) ?? [],
  detailsHtml: row.details_html,
  contentFormat: row.content_format,
  isDraft: row.is_draft,
  viewCount: Number(row.view_count ?? 0) || 0,
  authorName: row.author_name || "latitibabu",
  createdAt: row.created_at,
});

export async function loadBlogPosts(): Promise<BlogPost[]> {
  const client = createReadClient();
  if (!client) {
    return [];
  }

  let { data, error } = await client
    .from("blog_posts")
    .select(
      "id,slug,title,excerpt,cover_image_url,published_at,tags,details_html,content_format,is_draft,view_count,author_name,created_at",
    )
    .eq("is_draft", false)
    .order("published_at", { ascending: false });

  // Fall back gracefully if the view_count migration has not been applied yet.
  if (error) {
    const fallback = await client
      .from("blog_posts")
      .select(
        "id,slug,title,excerpt,cover_image_url,published_at,tags,details_html,content_format,is_draft,author_name,created_at",
      )
      .eq("is_draft", false)
      .order("published_at", { ascending: false });
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error || !data?.length) {
    return [];
  }

  return (data as BlogRow[]).map(mapBlogRow);
}

export async function loadMostViewedBlogPosts(limit = 3): Promise<BlogPost[]> {
  const client = createReadClient();
  if (!client) {
    return [];
  }

  let { data, error } = await client
    .from("blog_posts")
    .select(
      "id,slug,title,excerpt,cover_image_url,published_at,tags,details_html,content_format,is_draft,view_count,author_name,created_at",
    )
    .eq("is_draft", false)
    .order("view_count", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(limit);

  if (error) {
    const fallback = await client
      .from("blog_posts")
      .select(
        "id,slug,title,excerpt,cover_image_url,published_at,tags,details_html,content_format,is_draft,author_name,created_at",
      )
      .eq("is_draft", false)
      .order("published_at", { ascending: false })
      .limit(limit);
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error || !data?.length) {
    return [];
  }

  return (data as BlogRow[]).map(mapBlogRow);
}

export async function loadTestimonials(): Promise<Testimonial[]> {
  const client = createReadClient();
  if (!client) {
    return [];
  }

  const { data, error } = await client
    .from("client_testimonials")
    .select(
      "id,name,role,photo_url,quote_md,is_published,created_at",
    )
    .eq("is_published", true)
    .order("created_at", { ascending: false });

  if (error || !data?.length) {
    return [];
  }

  return (data as TestimonialRow[]).map((row) => {
    const photo = row.photo_url?.trim();
    return {
      id: row.id,
      name: row.name,
      role: row.role?.trim() || undefined,
      photo: photo || undefined,
      quoteMd: row.quote_md,
      isPublished: row.is_published,
      createdAt: row.created_at,
    };
  });
}

export async function loadHeroContent(): Promise<HeroContent | null> {
  const client = createReadClient();
  if (!client) {
    return null;
  }

  const { data, error } = await client
    .from("hero_content")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1);

  if (error || !data?.length) {
    return null;
  }

  const row = data[0] as HeroRow;
  const imageUrl = row.image_url?.trim();

  return {
    eyebrow: row.eyebrow,
    headline: row.headline,
    bodyMd: row.body_md,
    cta1Label: row.cta1_label?.trim() || undefined,
    cta1Href: row.cta1_href?.trim() || undefined,
    cta2Label: row.cta2_label?.trim() || undefined,
    cta2Href: row.cta2_href?.trim() || undefined,
    cta3Label: row.cta3_label?.trim() || undefined,
    cta3Href: row.cta3_href?.trim() || undefined,
    imageEnabled: row.image_enabled,
    imageUrl: imageUrl || undefined,
    imageAlt: row.image_alt?.trim() || undefined,
    layout: row.layout,
    availabilityLabel: row.availability_label?.trim() || undefined,
    availabilityValue: row.availability_value?.trim() || undefined,
  };
}

export async function loadDevJourneyItems(): Promise<DevJourneyItem[]> {
  const client = createReadClient();
  if (!client) {
    return [];
  }

  const { data, error } = await client
    .from("dev_journey_items")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error || !data?.length) {
    return [];
  }

  return (data as DevJourneyRow[]).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    links: normalizeLinks(row.links),
    isFeatured: row.is_featured,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  }));
}

export async function loadCertifications(): Promise<Certification[]> {
  const client = createReadClient();
  if (!client) {
    return [];
  }

  const { data, error } = await client
    .from("certifications")
    .select("id,title,issuer,url,issued_at,sort_order,created_at")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error || !data?.length) {
    return [];
  }

  return (data as CertificationRow[]).map((row) => {
    const issuer = row.issuer?.trim();
    const url = row.url?.trim();
    const issuedAt = row.issued_at?.trim();
    return {
      id: row.id,
      title: row.title,
      ...(issuer ? { issuer } : {}),
      ...(url ? { url } : {}),
      ...(issuedAt ? { issuedAt } : {}),
      sortOrder: row.sort_order,
      createdAt: row.created_at,
    };
  });
}

export async function loadStats(): Promise<StatItem[]> {
  const client = createReadClient();
  if (!client) {
    return [];
  }

  const { data, error } = await client
    .from("stats")
    .select("id,label,value,sort_order,created_at,updated_at")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error || !data?.length) {
    return [];
  }

  return (data as StatsRow[]).map((row) => ({
    id: row.id,
    label: row.label,
    value: row.value,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}
