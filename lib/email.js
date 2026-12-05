// Sends emails through Resend (resend.com — free for 3,000 emails a month), like Kíláàsì.
// Settings: RESEND_API_KEY (secret), EMAIL_FROM e.g. "Dánrawò <danrawo@ibileworld.com>"
import { escapeHtml } from "./util.js";

export async function sendEmail(env, { to, subject, html, text }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM || "Dánrawò <danrawo@ibileworld.com>", to: [to], subject, html, text }),
  });
  if (!res.ok) console.log("resend error", res.status, await res.text().catch(() => ""));
  return res.ok;
}

const wrap = (inner) => `<!doctype html><html><body style="margin:0;background:#ffffff;font-family:Arial,sans-serif;color:#000">
<div style="max-width:480px;margin:0 auto;padding:32px 24px">
<p style="font-size:30px;font-weight:900;line-height:.9;margin:0 0 6px">ìrìnkè<br><span style="color:#FF3131;padding-left:14px">rindò</span></p>
<p style="margin:0 0 24px;color:#5b5454;font-size:14px">Dánrawò · for Irinkerindo reporters</p>
${inner}
<p style="margin-top:32px;color:#5b5454;font-size:13px">Questions? Message the producer on WhatsApp.</p>
</div></body></html>`;

export function signInEmail(link, code, minutes) {
  const safe = escapeHtml(link);
  return {
    subject: `Dánrawò sign-in code: ${code}`,
    html: wrap(`<p style="font-size:16px">Ẹ n lẹ́! Tap the button to sign in to Dánrawò.</p>
<p style="margin:28px 0"><a href="${safe}" style="background:#000;color:#fff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:999px;display:inline-block">Sign in to Dánrawò</a></p>
<p style="font-size:16px;margin:0 0 6px">Using Dánrawò as an app on an iPhone? Type this code in the app instead:</p>
<p style="font-size:34px;font-weight:900;letter-spacing:.18em;margin:0 0 24px">${code}</p>
<p style="font-size:14px;color:#5b5454">The link and code work once and expires in ${minutes} minutes. Open it on the phone you'll use for the quiz: you'll stay signed in there. If you didn't ask for it, you can ignore this email.</p>`),
    text: `Ẹ n lẹ́! Sign in to Dánrawò: ${link}\n\nOr type this code in the app: ${code}\n\nThe link and code work once and expires in ${minutes} minutes. Open it on the phone you'll use for the quiz.`,
  };
}
