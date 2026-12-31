/**
 * The sign-in library writes its emails itself, in plain English text, and can't be told otherwise yet. They all pass
 * through devEmail.ts, which dresses them here: Coilà's look and words, in the person's language. One we don't recognise goes out as it came.
 */
type Words = { subject: string; title: string; body: string[]; button: string; after: string[] };
/** `img`: its pictures, public/assets/images/email-<img>-<lang>.png (the button) and email-<img>-title-<lang>.png. */
type Kind = { img: string; link: (text: string, site: string) => string | null; fr: Words; en: Words };
export type Lang = "fr" | "en";

const HELP = "hello@coila.app";
const linkIn = (text: string) => text.match(/https?:\/\/\S+/)?.[0] ?? null;

/** The library's subject for the email that confirms an address. */
export const SIGN_UP = "Validate your email address";

/** By the library's own subject. Changed a title or a button's words? Draw them again: `node scripts/email-images.mjs`. */
export const KINDS: Record<string, Kind> = {
  [SIGN_UP]: {
    img: "confirm",
    link: linkIn,
    fr: { subject: "Bienvenue sur Coilà ! Confirme ton adresse", title: "T'es à Marseille ?", body: ["Bienvenue dans la bande ! Plus qu'une étape avant les bonnes adresses, les amis et les cafés en terrasse.", "Tape ce code là où tu t'es inscrit :"], button: "Confirmer mon adresse", after: ["Le code et le bouton marchent pendant 1 heure. Le bouton, seulement dans le navigateur où tu t'es inscrit. Ce n'était pas toi ? Ignore cet e-mail."] },
    en: { subject: "Welcome to Coilà! Confirm your email", title: "Welcome to Marseille!", body: ["Welcome to the crew! You're just one step away from good cafés, good friends and coffee in the sun.", "Type this code where you signed up:"], button: "Confirm my email", after: ["The code and the button work for 1 hour. The button, only in the browser where you signed up. Wasn't you? Ignore this email."] },
  },
  "Reset your password": {
    img: "reset",
    link: linkIn,
    fr: { subject: "Choisis un nouveau mot de passe", title: "Mot de passe oublié ?", body: ["Ça arrive à tout le monde. Pas encore pris ton café, peut-être ? T'inquiète, on est là.", "Choisis un nouveau mot de passe et c'est reparti :"], button: "Nouveau mot de passe", after: ["Ce lien marche pendant 10 minutes, dans le navigateur où tu l'as demandé. Ce n'était pas toi ? Ignore cet e-mail : ton mot de passe ne changera pas."] },
    en: { subject: "Choose a new password", title: "Forgot your password?", body: ["It happens to the best of us. Maybe you haven't had your coffee yet? No worries, we've got your back.", "Choose a new password and you're back in:"], button: "New password", after: ["This link works for 10 minutes, in the browser where you asked for it. Wasn't you? Ignore this email: your password won't change."] },
  },
  "Your sign-in link": {
    img: "sign-in",
    link: linkIn,
    fr: { subject: "Ton lien de connexion", title: "Te revoilà !", body: ["Pas besoin de mot de passe quand un café bien chaud t'attend. Appuie sur le bouton et c'est reparti."], button: "Me connecter", after: ["Ce lien marche une seule fois, pendant 10 minutes, dans le navigateur où tu l'as demandé. Ce n'était pas toi ? Ignore cet e-mail : personne ne touchera à ton café."] },
    en: { subject: "Your sign-in link", title: "Good to see you!", body: ["No need to fuss with passwords when you've got a hot one waiting. Tap the button and you're back in."], button: "Sign me in", after: ["This link works once, for 10 minutes, in the browser where you asked for it. Wasn't you? Ignore this email: nobody's touching your coffee."] },
  },
  "Your password was changed": {
    img: "not-me",
    link: (_text, site) => `${site}/forgot-password`,
    fr: { subject: "Ton mot de passe a changé", title: "Ton mot de passe a changé", body: ["C'était toi ? Alors tout va bien, retourne à ton café.", "Sinon, choisis un nouveau mot de passe tout de suite :"], button: "Ce n'était pas moi", after: [`Besoin d'aide ? Écris à ${HELP}.`] },
    en: { subject: "Your password was changed", title: "Password changed", body: ["Was that you? Then all's well, back to your coffee.", "If not, choose a new password straight away:"], button: "It wasn't me", after: [`Need a hand? Write to ${HELP}.`] },
  },
};
const COMMON = {
  fr: { bye: "À bientôt,", from: "Tom", copy: "Le bouton ne marche pas ? Copie ce lien :", or: "Ou, si c'est dans le même navigateur :" },
  en: { bye: "Cheers,", from: "Tom", copy: "Button not working? Copy this link:", or: "Or, if it's the same browser:" },
};

/** French puts a space before ? ! and :, which mustn't end up starting a line. */
const esc = (s: string) => s.replace(/ (?=[?!:])/g, "\u00a0").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FONT = "'Squada One','Arial Narrow',Arial,Helvetica,sans-serif";
const IMAGES = "https://coila.app/assets/images";
const TEXT = "font:400 16px/1.5 Arial,Helvetica,sans-serif;color:#222222;";
const SMALL = "font:400 13px/1.5 Arial,Helvetica,sans-serif;color:#5e5e5e;";
const p = (style: string, words: string) => `<p style="margin:0 0 16px;${style}">${esc(words).replace(/e-mail/g, "e&#8209;mail")}</p>`;

export type Email = { subject?: string; text?: string; html?: string };

/** `digits`: the code to type, for an email that has one. It is in the subject too: seen without opening anything. */
export function dress(email: Email, site: string, lang: Lang = "fr", digits?: string): Email {
  const kind = KINDS[email.subject ?? ""];
  const link = kind?.link(email.text ?? "", site);
  if (!kind || !link) return email;
  const w = kind[lang], c = COMMON[lang];
  const code = digits?.replace(/(\d{3})(?=\d)/, "$1 ");
  const subject = code ? `${code}${lang === "fr" ? ", ton code Coilà" : ", your Coilà code"}` : w.subject;
  const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(w.subject)}</title>
<style>@font-face{font-family:'Squada One';src:url(https://coila.app/fonts/SquadaOne-Regular.ttf) format('truetype');}</style></head>
<body style="margin:0;padding:0;background:#f5f0e9;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(w.body[0])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0e9;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:5px;border-bottom:5px solid #d9cdbd;">
<tr><td style="border-radius:5px 5px 0 0;background:#1f1f1f;"><img src="${IMAGES}/email-top.png" alt="Coilà" width="480" style="display:block;width:100%;height:auto;border:0;border-radius:5px 5px 0 0;font:400 32px/3 ${FONT};color:#f3e3c8;text-align:center;"></td></tr>
<tr><td style="padding:30px 28px 14px;">
  <h1 style="margin:0 0 14px;font:400 30px/1.15 ${FONT};color:#222222;"><img src="${IMAGES}/email-${kind.img}-title-${lang}.png" alt="${esc(w.title)}" width="310" style="display:block;width:310px;max-width:100%;height:auto;border:0;"></h1>
  ${w.body.map((x) => p(TEXT, x)).join("\n  ")}
  ${code ? `<p style="margin:22px 0;padding:14px 0;border-radius:5px;background:#f5f0e9;font:400 40px/1.1 ${FONT};letter-spacing:4px;color:#222222;text-align:center;">${code.replace(" ", "&nbsp;")}</p>${p(TEXT, c.or)}` : ""}
  <p style="margin:26px 0 28px;text-align:center;"><a href="${esc(link)}" style="display:inline-block;border-radius:5px;border-bottom:5px solid #8d653f;background:#c89b72;color:#222222;text-decoration:none;"><img src="${IMAGES}/email-${kind.img}-${lang}.png" alt="${esc(w.button)}" width="240" height="54" style="display:block;border:0;border-radius:5px 5px 0 0;font:400 20px/54px ${FONT};color:#222222;text-align:center;"></a></p>
  <p style="margin:0 0 16px;${TEXT}">${esc(c.bye)}<br>${esc(c.from)}</p>
</td></tr>
<tr><td style="padding:0 28px 10px;"><div style="border-top:1px solid #e8dfd3;font-size:0;line-height:0;margin-bottom:16px;">&nbsp;</div>
  ${w.after.map((x) => p(SMALL, x)).join("\n  ")}
</td></tr>
</table>
<p style="max-width:440px;margin:18px auto 0;${SMALL}font-size:12px;text-align:center;">${esc(c.copy)}<br><a href="${esc(link)}" style="color:#5e5e5e;word-break:break-all;">${esc(link)}</a></p>
<img src="${IMAGES}/email-logo.png" alt="Coilà" width="96" style="display:block;margin:26px auto 0;border:0;font:400 24px/1.2 ${FONT};color:#222222;text-align:center;">
<p style="margin:10px 0 0;${SMALL}font-size:12px;text-align:center;">Marseille · <a href="mailto:${HELP}" style="color:#5e5e5e;">${HELP}</a></p>
</td></tr></table></body></html>`;
  const text = [w.title, ...w.body, ...(code ? [code, c.or] : []), `${w.button}: ${link}`, `${c.bye}\n${c.from}`, ...w.after, `Coilà · Marseille · ${HELP}`].join("\n\n");
  return { subject, text, html };
}
