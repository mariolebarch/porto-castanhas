/* =====================================================================
   Porto Castanhas · castanhas realistas geradas em código
   Cada castanha é um SVG com relevo (feSpecularLighting), textura (feTurbulence)
   e sombreamento, convertido uma vez em PNG para animar leve.
   Castanha.png(tipo, semente, tamanho) -> Promise<dataURL>
   ===================================================================== */
(function () {
  /* formas em caixa 200×200, com pequenas variações por semente */
  function rnd(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

  function cajuPath(r) {
    const j = k => (r() - .5) * k;
    // rim gordinho: costas largas, ponta arredondada, curva interna rasa
    return `M ${36 + j(5)} ${82 + j(6)}
      C ${40 + j(6)} ${36 + j(6)}, ${106 + j(8)} ${12 + j(6)}, ${150 + j(6)} ${32 + j(6)}
      C ${188 + j(6)} ${52 + j(6)}, ${194 + j(6)} ${116 + j(6)}, ${164 + j(6)} ${152 + j(6)}
      C ${140 + j(6)} ${180 + j(6)}, ${96 + j(6)} ${192 + j(6)}, ${72 + j(4)} ${180 + j(4)}
      C ${52 + j(4)} ${170 + j(4)}, ${56 + j(4)} ${144 + j(4)}, ${78 + j(4)} ${138 + j(4)}
      C ${104 + j(4)} ${132 + j(4)}, ${122 + j(4)} ${116 + j(4)}, ${118 + j(4)} ${96 + j(4)}
      C ${114 + j(4)} ${78 + j(4)}, ${94 + j(4)} ${74 + j(4)}, ${80 + j(4)} ${86 + j(4)}
      C ${64 + j(4)} ${100 + j(4)}, ${32 + j(4)} ${108 + j(4)}, ${36 + j(5)} ${82 + j(6)} Z`;
  }
  function paraPath(r) {
    const j = k => (r() - .5) * k;
    // gomo comprido e anguloso, ponta mais fina em cima
    return `M ${98 + j(6)} ${8 + j(4)}
      C ${118 + j(6)} ${14 + j(6)}, ${146 + j(8)} ${58 + j(8)}, ${150 + j(6)} ${104 + j(8)}
      C ${156 + j(6)} ${150 + j(6)}, ${138 + j(6)} ${188 + j(4)}, ${104 + j(6)} ${192 + j(3)}
      C ${72 + j(6)} ${194 + j(4)}, ${52 + j(6)} ${170 + j(6)}, ${52 + j(6)} ${130 + j(8)}
      C ${52 + j(6)} ${84 + j(8)}, ${76 + j(8)} ${18 + j(6)}, ${98 + j(6)} ${8 + j(4)} Z`;
  }

  function svg(type, seed) {
    const r = rnd(seed + (type === 'para' ? 1000 : 0));
    const id = `${type}${seed}`;
    if (type === 'caju') {
      const d = cajuPath(r);
      const tone = r(); // torra levemente diferente em cada uma
      const c1 = tone > .5 ? '#F0DCB6' : '#ECD4A8', c2 = tone > .5 ? '#DDBA86' : '#D7B07A', c3 = '#B98A50';
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
<defs>
 <radialGradient id="g${id}" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#F7E9CC"/><stop offset=".35" stop-color="${c1}"/><stop offset=".75" stop-color="${c2}"/><stop offset="1" stop-color="${c3}"/></radialGradient>
 <filter id="f${id}" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="11" result="h"/>
  <feSpecularLighting in="h" surfaceScale="9" specularConstant=".5" specularExponent="11" lighting-color="#FFF8EA" result="sp"><fePointLight x="50" y="10" z="160"/></feSpecularLighting>
  <feComposite in="sp" in2="SourceAlpha" operator="in" result="spi"/>
  <feDiffuseLighting in="h" surfaceScale="7" diffuseConstant="1" lighting-color="#fff" result="df"><feDistantLight azimuth="225" elevation="48"/></feDiffuseLighting>
  <feComposite in="SourceGraphic" in2="df" operator="arithmetic" k1="1.15" k2="0" k3="0" k4="0" result="lit"/>
  <feTurbulence type="fractalNoise" baseFrequency=".95" numOctaves="3" seed="${seed}" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 .52  0 0 0 0 .34  0 0 0 0 .16  0 0 0 -1.3 .78" result="gr"/>
  <feComposite in="gr" in2="SourceAlpha" operator="in" result="gri"/>
  <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="${seed + 7}" result="m"/>
  <feColorMatrix in="m" type="matrix" values="0 0 0 0 .62  0 0 0 0 .40  0 0 0 0 .18  0 0 0 2.4 -1.25" result="tost"/>
  <feComposite in="tost" in2="SourceAlpha" operator="in" result="tosti"/>
  <feMerge result="base"><feMergeNode in="lit"/><feMergeNode in="tosti"/><feMergeNode in="gri"/></feMerge>
  <feComposite in="base" in2="spi" operator="arithmetic" k1="0" k2="1" k3=".35" k4="0"/>
 </filter>
 <clipPath id="c${id}"><path d="${d}"/></clipPath>
</defs>
<g filter="url(#f${id})"><path d="${d}" fill="url(#g${id})"/>
 <g clip-path="url(#c${id})" fill="none" stroke-linecap="round">
  <path d="M54 74 C 84 36, 140 32, 166 76 C 180 104, 170 140, 140 164" stroke="#A97A42" stroke-opacity=".22" stroke-width="2"/>
 </g></g>
</svg>`;
    }
    // castanha-do-pará: polpa creme com a película marrom rasgada por cima
    const d = paraPath(r);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
<defs>
 <linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4E7CC"/><stop offset=".6" stop-color="#E3CFA7"/><stop offset="1" stop-color="#C9AE82"/></linearGradient>
 <filter id="f${id}" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="12" result="h"/>
  <feSpecularLighting in="h" surfaceScale="8" specularConstant=".7" specularExponent="20" lighting-color="#FFF6E6" result="sp"><fePointLight x="60" y="20" z="170"/></feSpecularLighting>
  <feComposite in="sp" in2="SourceAlpha" operator="in" result="spi"/>
  <feDiffuseLighting in="h" surfaceScale="7" diffuseConstant="1" lighting-color="#fff" result="df"><feDistantLight azimuth="225" elevation="50"/></feDiffuseLighting>
  <feComposite in="SourceGraphic" in2="df" operator="arithmetic" k1="1.12" k2="0" k3="0" k4="0" result="lit"/>
  <!-- película: manchas irregulares, com rugas -->
  <feTurbulence type="fractalNoise" baseFrequency=".03 .012" numOctaves="4" seed="${seed}" result="m"/>
  <feColorMatrix in="m" type="matrix" values="0 0 0 0 .40  0 0 0 0 .22  0 0 0 0 .13  0 0 0 5 -1.75" result="pel"/>
  <feTurbulence type="fractalNoise" baseFrequency=".4 .03" numOctaves="3" seed="${seed + 3}" result="rug"/>
  <feColorMatrix in="rug" type="matrix" values="0 0 0 0 .2  0 0 0 0 .1  0 0 0 0 .06  0 0 0 -1.5 .75" result="rug2"/>
  <feColorMatrix in="rug" type="matrix" values="0 0 0 0 .55  0 0 0 0 .38  0 0 0 0 .26  0 0 0 2.4 -1.35" result="rug3"/>
  <feComposite in="rug3" in2="pel" operator="in" result="rug3i"/>
  <feComposite in="rug2" in2="pel" operator="in" result="rugi"/>
  <feMerge result="skin"><feMergeNode in="pel"/><feMergeNode in="rugi"/><feMergeNode in="rug3i"/></feMerge>
  <feComposite in="skin" in2="SourceAlpha" operator="in" result="skini"/>
  <feComposite in="skini" in2="df" operator="arithmetic" k1="1.25" k2="0" k3="0" k4="0" result="skinlit"/>
  <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="${seed + 9}" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 .45  0 0 0 0 .32  0 0 0 0 .18  0 0 0 -1.2 .62" result="gr"/>
  <feComposite in="gr" in2="SourceAlpha" operator="in" result="gri"/>
  <feMerge result="base"><feMergeNode in="lit"/><feMergeNode in="gri"/><feMergeNode in="skinlit"/></feMerge>
  <feComposite in="base" in2="spi" operator="arithmetic" k1="0" k2="1" k3=".45" k4="0"/>
 </filter>
 <clipPath id="c${id}"><path d="${d}"/></clipPath>
</defs>
<g filter="url(#f${id})"><path d="${d}" fill="url(#g${id})"/>
 <g clip-path="url(#c${id})" fill="none" stroke-linecap="round">
  <path d="M100 18 C 112 60, 116 120, 106 186" stroke="#8C6A44" stroke-opacity=".35" stroke-width="2"/>
  <path d="M96 22 C 84 70, 70 120, 58 160" stroke="#fff" stroke-opacity=".3" stroke-width="4"/>
 </g></g>
</svg>`;
  }

  const cache = {};
  function png(type, seed = 1, size = 220) {
    const k = `${type}-${seed}-${size}`; if (cache[k]) return cache[k];
    return cache[k] = new Promise(ok => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = size;
        c.getContext('2d').drawImage(img, 0, 0, size, size);
        try { ok(c.toDataURL('image/png')); } catch (e) { ok(img.src); }
      };
      img.onerror = () => ok('');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(type, seed));
    });
  }
  window.Castanha = { svg, png };
})();
