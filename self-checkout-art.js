(() => {
  const ink = '#262d38';
  const cream = '#f8edcf';
  const illustrations = {
    bread: [
      ['M17 80C12 71 19 56 28 46L58 10C66 1 80 2 85 11C91 21 84 39 76 51L49 89C39 102 25 96 17 80Z', '#d49240'],
      ['M23 77C21 69 28 59 35 51L63 16C70 7 78 8 82 14C86 21 80 35 73 46L45 84C37 93 27 88 23 77Z', '#efbb62', 0],
      ['M50 29Q63 20 72 25Q62 34 52 35Q47 34 50 29ZM39 45Q52 36 63 41Q54 50 42 52Q36 51 39 45ZM27 63Q40 55 52 59Q44 67 33 70Q28 71 27 63Z', cream, 2],
      ['M36 82Q43 79 47 72M74 14L78 16M21 73L22 77', null, 1.35]
    ],
    milk: [
      ['M23 22L24 10L69 6L71 16L82 30L84 87L65 96L20 91L18 35Z', '#b9d7e5'],
      ['M19 35L65 37L65 96L20 91Z', '#f1eeda', 2.4],
      ['M65 37L82 30L84 87L65 96Z', '#72a4c4', 2.2],
      ['M20 54L65 58L65 79L20 74Z', '#416fa4', 0],
      ['M65 58L83 51L84 72L65 79Z', '#365d8b', 0],
      ['M23 22L71 16M23 22L19 35L65 37L71 16L82 30L65 37', null, 2.5],
      ['M42 60Q50 67 46 71Q40 75 37 70Q35 67 42 60Z', cream, 0],
      ['M25 43L39 44M25 47L35 48', null, 1.4]
    ],
    chocolate: [
      ['M28 8L73 7L78 12L75 93L68 96L28 94L25 89L26 13Z', '#a3607e'],
      ['M26 16L76 15L75 27L26 27ZM26 78L75 79L75 91L26 90Z', '#e7bd85', 0],
      ['M31 32Q51 28 70 33L70 73L31 72Z', '#eacaa1', 2],
      ['M39 42L63 40L64 60L41 63Z', '#82514b', 2],
      ['M41 52L63 50M50 42L51 61M57 41L58 60M30 13L30 21M68 83L68 92', null, 1.25]
    ],
    grapes: [
      ['M10 30Q45 20 86 27L92 37L85 76L17 81L8 69Z', '#aeb68b'],
      ['M12 34Q48 29 87 33L83 67L17 71Z', '#dedfba', 2],
      ['M20 51C16 41 29 36 35 43C37 35 51 33 56 43C63 36 76 40 76 47C88 47 81 59 74 60C72 68 62 69 56 64C49 70 40 69 37 64C23 70 16 61 20 51Z', '#7e9450', 2],
      ['M19 51Q26 45 34 50Q40 55 36 64M35 44Q43 44 47 50Q50 57 45 62M48 50Q54 47 59 53Q64 59 56 64M56 43Q63 44 67 49Q72 54 68 60M76 47L73 53M44 45Q43 38 50 34', null, 1.5],
      ['M10 30Q43 20 86 27L92 37Q54 33 8 41Z', '#e4e7c5', 2.2],
      ['M13 69L17 74L83 70L88 64', null, 1.65]
    ],
    'basket-back': [
      ['M4 15Q43 1 95 13L90 29L8 30Z', '#ded9a9', 2.5],
      ['M8 24Q46 11 91 21L96 34L7 35Z', '#b5b385', 2.1],
      ['M13 86Q45 78 88 86L83 93Q46 98 17 92Z', '#a89f78', 1.8]
    ],
    'basket-front': [
      ['M4 10Q42 4 96 10L87 89Q50 96 13 87ZM5 23Q42 19 95 23M8 42Q46 37 93 41M10 62Q47 57 90 60M12 79Q51 76 89 78M19 10L28 89M36 8L39 91M53 7L52 92M69 8L66 91M84 8L78 90', null, 2.15],
      ['M4 10Q42 4 96 10M13 87Q50 96 87 89', null, 3.4],
      ['M13 88L18 95Q48 100 82 95L87 89', '#e5d2a5', 2]
    ],
    'bag-back': [
      ['M24 29L22 13Q22 6 31 5L58 3Q65 4 67 11L69 25L61 26L58 12L30 14L32 29Z', '#c19356', 2],
      ['M7 28L36 18L92 22L96 37L67 47L12 44Z', '#b08756', 2.3],
      ['M12 31L37 24L88 27L91 36L67 45L16 40Z', '#76563c', 1.6]
    ],
    'bag-front': [
      ['M9 38L33 33L48 41L92 32L88 88Q74 95 49 98L17 91Z', '#d9af70', 2.4],
      ['M9 38L33 33L37 88L49 98L17 91Z', '#bf9258', 0],
      ['M33 33L37 88L49 98M37 88L17 91', null, 1.75],
      ['M52 41L51 25Q50 18 59 16L80 13Q87 13 88 20L89 32L82 34L80 22L59 25L60 39Z', '#e2b97c', 2],
      ['M58 69Q66 64 75 66M56 74Q62 71 68 72M77 83L82 79', null, 1.2]
    ]
  };

  // These small, original ink drawings are rasterized once for the tile, drag preview and receipt.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 240;
  const context = canvas.getContext('2d');
  if (!context) return;

  for (const [name, paths] of Object.entries(illustrations)) {
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(2.22, 0, 0, 2.22, 9, 9);
    context.strokeStyle = ink;
    context.lineCap = 'round';
    context.lineJoin = 'round';

    for (const [outline, fill, weight = 2.7] of paths) {
      const path = new Path2D(outline);
      if (fill) {
        context.fillStyle = fill;
        context.fill(path);
      }
      if (weight) {
        context.lineWidth = weight;
        context.stroke(path);
      }
    }

    context.save();
    context.resetTransform();
    context.globalCompositeOperation = 'source-atop';
    let seed = 417;
    const grain = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let fleck = 0; fleck < 5500; fleck++) {
      context.fillStyle = fleck % 2 ? '#f8edcf38' : '#49392920';
      context.fillRect(grain() * 240, grain() * 240, 1 + grain() * 2, 1 + grain());
    }
    context.restore();

    document.documentElement.style.setProperty(`--checkout-${name}-art`, `url("${canvas.toDataURL()}")`);
  }
})();
