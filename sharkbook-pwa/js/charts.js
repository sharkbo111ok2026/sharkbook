/* 小鲨记账 · 轻量 SVG / HTML 图表 */
(function () {
  'use strict';

  const Charts = {
    /**
     * 环形占比图
     * @param {{name:string,value:number,color:string}[]} items
     * @param {{size?:number, thickness?:number, gap?:number}} opts
     */
    donut(items, opts) {
      opts = opts || {};
      const size = opts.size || 188;
      const thickness = opts.thickness || 20;
      const r = (size - thickness) / 2 - 2;
      const cx = size / 2;
      const cy = size / 2;
      const circumference = 2 * Math.PI * r;
      const total = items.reduce((s, it) => s + it.value, 0);
      const gap = items.length > 1 ? (opts.gap == null ? 3 : opts.gap) : 0;

      let offset = 0;
      let arcs = '';
      if (total > 0) {
        items.forEach((it, i) => {
          const ratio = it.value / total;
          const raw = ratio * circumference;
          const len = Math.max(raw - gap, 1.5);
          arcs += `<circle class="donut-arc" cx="${cx}" cy="${cy}" r="${r}" fill="none"
            stroke="${it.color}" stroke-width="${thickness}" stroke-linecap="round"
            stroke-dasharray="${len.toFixed(2)} ${(circumference - len).toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}"
            style="animation-delay:${80 + i * 60}ms"
            transform="rotate(-90 ${cx} ${cy})"><title>${it.name}</title></circle>`;
          offset += raw;
        });
      }
      return `<svg class="donut-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="分类占比">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${thickness}"/>
        ${arcs}
      </svg>`;
    },

    /**
     * 柱状趋势图
     * @param {{label:string, value:number, hint?:string}[]} data
     */
    bars(data, opts) {
      opts = opts || {};
      const max = Math.max.apply(null, data.map((d) => d.value).concat([1]));
      const showEvery = opts.labelEvery || 5;
      const cols = data.map((d, i) => {
        const h = d.value > 0 ? Math.max(3, (d.value / max) * 100) : 0;
        const show = i === 0 || (i + 1) % showEvery === 0 ||
          (i === data.length - 1 && (i + 1) % showEvery >= 3);
        const label = show ? d.label : '';
        const title = `${d.hint || d.label}  ¥${window.Money.fmt(d.value)}`;
        return `<div class="bar-col" title="${title}">
          <i class="bar" style="height:${h.toFixed(1)}%;animation-delay:${i * 14}ms"></i>
          <span class="bar-x">${label}</span>
        </div>`;
      }).join('');
      return `<div class="bar-chart" style="--cols:${data.length}">${cols}</div>`;
    },

    /** 迷你趋势线（近 6 个月） */
    spark(points, opts) {
      opts = opts || {};
      const w = 280, h = 72, pad = 4;
      const max = Math.max.apply(null, points.concat([1]));
      const min = Math.min.apply(null, points.concat([0]));
      const span = max - min || 1;
      const step = (w - pad * 2) / Math.max(points.length - 1, 1);
      const coords = points.map((v, i) => {
        const x = pad + i * step;
        const y = h - pad - ((v - min) / span) * (h - pad * 2);
        return [x, y];
      });
      const line = coords.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
      const area = `${line} L${coords[coords.length - 1][0].toFixed(1)} ${h} L${coords[0][0].toFixed(1)} ${h} Z`;
      return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <defs><linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity=".28"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient></defs>
        <path d="${area}" fill="url(#sparkFill)"/>
        <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    }
  };

  window.Charts = Charts;
})();
