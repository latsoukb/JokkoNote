/** Le stylo rouge : traits en coordonnées relatives à la largeur de la page, donc valables à toute taille. */
export const RED = '#e3141c';
export const WIDTH = 0.0042; // épaisseur, en fraction de la largeur de page

export const drawStroke = (g, stroke, width) => {
  const pts = stroke.points;
  g.strokeStyle = RED;
  g.fillStyle = RED;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (pts.length === 1) {
    g.beginPath();
    g.arc(pts[0][0] * width, pts[0][1] * width, (WIDTH * width) / 2, 0, Math.PI * 2);
    g.fill();
    return;
  }
  // Courbes passant par les milieux : un trait lisse ; la pression du stylet module l'épaisseur.
  for (let i = 1; i < pts.length; i += 1) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    g.lineWidth = WIDTH * width * (0.6 + 0.8 * (b[2] ?? 0.5));
    g.beginPath();
    g.moveTo(((i === 1 ? a[0] : (a[0] + b[0]) / 2)) * width, (i === 1 ? a[1] : (a[1] + b[1]) / 2) * width);
    g.quadraticCurveTo(b[0] * width, b[1] * width, (c ? (b[0] + c[0]) / 2 : b[0]) * width, (c ? (b[1] + c[1]) / 2 : b[1]) * width);
    g.stroke();
  }
};

/** La gomme enlève les traits entiers qu'elle touche. */
export const touches = (stroke, x, y, radius = 0.015) => {
  const pts = stroke.points;
  for (let i = 0; i < pts.length; i += 1) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1] || pts[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
    if (Math.hypot(x - ax - t * dx, y - ay - t * dy) <= radius) return true;
  }
  return false;
};
