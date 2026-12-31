import { t } from "./i18n";
import { qrSquares } from "./qrSvg";

/** An Instagram story: 9:16. The drawing is 820 wide. */
const WIDTH = 1080, HEIGHT = 1920, W = 820;
/** How far down it starts: the top and the bottom of a story are under Instagram's own buttons. */
const DOWN = 122;
const INK = "#1f1f1f", BG = "#f5f0e9", EDGE = "#d9cdbd";
/** The app's own font, read from the page (--font). */
const family = () => getComputedStyle(document.documentElement).getPropertyValue("--font");

/** Your invite as a picture, for a story, to send or to print: the logo, your code on its card, and a word from you. Always in the light colours. */
export async function invitePicture(url: string, username: string) {
  const logo = new Image();
  logo.src = "/assets/images/invite-logo.svg";
  const words = t("What are you up to?\nComing for a coffee?").toUpperCase(), at = `@${username}`;
  await Promise.all([logo.decode(), document.fonts.load(`40px ${family()}`, words + at)]);
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d")!, k = WIDTH / W;
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  g.fillStyle = BG;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  g.setTransform(k, 0, 0, k, 0, DOWN * k);
  g.drawImage(logo, W / 2 - 193, 54, 386, 386);

  const card = (y: number, colour: string) => { g.fillStyle = colour; g.beginPath(); g.roundRect(W / 2 - 240.5, y, 481, 538, 6); g.fill(); };
  card(399, EDGE);
  card(396, "#ffffff");

  // Its squares are whole pixels, so their edges stay sharp.
  const { n, isDark } = qrSquares(url), px = Math.floor((392 * k) / n), x = Math.round((WIDTH - n * px) / 2), y = Math.round((DOWN + 636) * k - (n * px) / 2);
  g.save();
  g.resetTransform();
  g.fillStyle = INK;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (isDark(r, c)) g.fillRect(x + c * px, y + r * px, px, px);
  g.restore();

  g.fillStyle = INK;
  g.textAlign = "center";
  /** A line whose capitals are `tall`, or smaller if it's too long for `room`. */
  const line = (said: string, bottom: number, tall: number, room: number) => {
    g.font = `100px ${family()}`;
    const size = Math.min((tall * 100) / g.measureText("H").actualBoundingBoxAscent, (room * 100) / g.measureText(said).width);
    g.font = `${size}px ${family()}`;
    g.fillText(said, W / 2, bottom);
  };
  line(at, 900, 27, 440);
  // The slogan's two lines, in one size: the longest one decides.
  const [one, two] = words.split("\n");
  g.font = `100px ${family()}`;
  const wide = Math.max(g.measureText(one).width, g.measureText(two).width);
  const [a, b] = [one, two].map((said) => (700 * g.measureText(said).width) / wide);
  line(one, 1009, 35, a);
  line(two, 1074, 35, b);
  return canvas.toDataURL("image/png");
}
