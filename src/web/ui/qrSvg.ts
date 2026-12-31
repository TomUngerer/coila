import qrcode from "qrcode-generator";

/** The code's squares: how many a side, and whether one is dark. */
export function qrSquares(value: string) {
  const q = qrcode(0, "M");
  q.addData(value);
  q.make();
  return { n: q.getModuleCount(), isDark: (r: number, c: number) => q.isDark(r, c) };
}

/** An SVG QR code. */
export function qrSvg(value: string, color = "#222222", bg = "#ffffff") {
  const { n, isDark } = qrSquares(value);
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="${bg}"/><path d="${d}" fill="${color}"/></svg>`;
}
