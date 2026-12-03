"use client";

import { useState } from "react";
import { FiMail, FiCheck, FiCopy } from "react-icons/fi";

export const projectServices = [
  { name: "Odoo customization", prompt: "Which Odoo version and workflow are you working with?" },
  { name: "Odoo theme development", prompt: "Which screens or parts of the Odoo experience need redesigning?" },
  { name: "Full-stack web app", prompt: "Who will use the app and what should they be able to do?" },
  { name: "System integration", prompt: "Which systems need to connect and what should move between them?" },
];

export default function ProjectBrief() {
  const [service, setService] = useState(0);
  const [details, setDetails] = useState("");
  const [timing, setTiming] = useState("");
  const [feedback, setFeedback] = useState("");
  const selected = projectServices[service];
  const subject = `Project inquiry — ${selected.name}`;
  const body = [
    "Hi Lati,",
    "",
    `I’d like to discuss ${selected.name.toLowerCase()}.`,
    ...(timing ? [`Target timeline: ${timing}`] : []),
    ...(details.trim() ? ["", details.trim()] : []),
  ].join("\n");

  const emailDraft = `mailto:hello@latitibabu.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  async function copyBrief() {
    try {
      await navigator.clipboard.writeText(`To: hello@latitibabu.com\nSubject: ${subject}\n\n${body}`);
      setFeedback("Brief copied.");
    } catch {
      setFeedback("Clipboard unavailable. You can still open the email draft.");
    }
  }

  return (
    <div className="brief-layout">
      <div>
        <h2 id="brief-heading" className="home-section-title font-heading">What are you building?</h2>
        <p className="mt-4 max-w-sm text-base leading-7 text-[var(--color-on-surface-variant)]">
          Tell me what you need and turn it into an email you can review before sending.
        </p>
      </div>
      <form className="brief-form" aria-labelledby="brief-heading" onChange={() => setFeedback("")}>
        <fieldset>
          <legend>What can I help with?</legend>
          <div className="brief-options">
            {projectServices.map((item, index) => (
              <label className="brief-option" key={item.name}>
                <input type="radio" name="service" checked={service === index} onChange={() => setService(index)} />
                <span>{item.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="brief-field">
          Target timeline <span>(optional)</span>
          <select value={timing} onChange={(event) => setTiming(event.target.value)}>
            <option value="">Select a timeline</option>
            <option>As soon as possible</option>
            <option>Within a month</option>
            <option>In 1–3 months</option>
            <option>Still exploring</option>
          </select>
        </label>
        <label className="brief-field">
          Project details <span>(optional)</span>
          <textarea rows={4} maxLength={1000} placeholder={selected.prompt} value={details} onChange={(event) => setDetails(event.target.value)} />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <a href={emailDraft} className="portfolio-button brief-submit"><FiMail aria-hidden /> Open email draft</a>
          <button type="button" className="portfolio-button" onClick={copyBrief}>
            {feedback === "Brief copied." ? <FiCheck aria-hidden /> : <FiCopy aria-hidden />} Copy brief
          </button>
        </div>
        {feedback && <p role="status" className="text-sm">{feedback}</p>}
      </form>
    </div>
  );
}
