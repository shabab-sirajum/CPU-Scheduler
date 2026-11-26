// Tara-r background (shob page-e use hoy)
(function () {
  const cv = document.getElementById("sky");
  if (!cv) return;
  const cx = cv.getContext("2d");
  let W, H, stars = [];
  const colors = ["#7fe7ff", "#ffffff", "#ff9bd5", "#ffd37f", "#8dff9b"];
  function size() {
    W = cv.width = innerWidth; H = cv.height = innerHeight;
    stars = Array.from({ length: Math.round(W * H / 9000) }, () => ({
      x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + .4,
      v: Math.random() * .22 + .04, c: colors[Math.floor(Math.random() * colors.length)],
    }));
  }
  function draw() {
    cx.clearRect(0, 0, W, H);
    for (const s of stars) {
      cx.fillStyle = s.c; cx.shadowColor = s.c; cx.shadowBlur = 8;
      cx.beginPath(); cx.arc(s.x, s.y, s.r, 0, 6.3); cx.fill();
      s.y -= s.v;
      if (s.y < -5) { s.y = H + 5; s.x = Math.random() * W; }
    }
    if (!still) requestAnimationFrame(draw);
  }
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  addEventListener("resize", () => { size(); if (still) draw(); });
  size(); draw();
})();
