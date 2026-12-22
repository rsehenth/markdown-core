<template>
  <!-- Original Markdown Core artwork: source markers on the left, rendered page on the right. -->
  <svg
    class="welcome-art"
    viewBox="0 0 440 132"
    aria-hidden="true"
    focusable="false"
  >
    <rect
      class="sheet"
      x="1"
      y="1"
      width="180"
      height="130"
      rx="10"
    />
    <g class="source">
      <text
        x="20"
        y="32"
      ># Title</text>
      <text
        x="20"
        y="56"
      >**bold** text</text>
      <text
        x="20"
        y="80"
      >- [x] done</text>
      <text
        x="20"
        y="104"
      >```js</text>
    </g>

    <path
      class="flow"
      d="M190 66h18M232 66h18m-6-5 6 5-6 5"
    />
    <path
      class="core"
      d="m220 54 12 12-12 12-12-12z"
    />

    <rect
      class="sheet"
      x="259"
      y="1"
      width="180"
      height="130"
      rx="10"
    />
    <g class="page">
      <rect
        class="ink"
        x="278"
        y="20"
        width="88"
        height="12"
        rx="3"
      />
      <rect
        class="ink"
        x="278"
        y="47"
        width="38"
        height="7"
        rx="3"
      />
      <rect
        class="soft"
        x="321"
        y="47"
        width="72"
        height="7"
        rx="3"
      />
      <rect
        class="accent"
        x="278"
        y="68"
        width="13"
        height="13"
        rx="3"
      />
      <path
        class="tick"
        d="m281 74.5 2.5 2.5 4.5-5"
      />
      <rect
        class="soft"
        x="299"
        y="71"
        width="58"
        height="7"
        rx="3"
      />
      <rect
        class="code"
        x="278"
        y="92"
        width="142"
        height="26"
        rx="5"
      />
      <path
        class="token"
        d="M288 101h22m8 0h38M288 110h46"
      />
    </g>
  </svg>
</template>

<style scoped>
.welcome-art {
  display: block;
  width: 100%;
  max-width: 440px;
  height: auto;
  margin: 18px 0;
}
.sheet {
  fill: var(--editorColor04, transparent);
  stroke: var(--editorColor10);
  stroke-width: 1.5;
}
.source text {
  fill: var(--editorColor80);
  font: 13px 'DejaVu Sans Mono', Consolas, monospace;
}
.ink {
  fill: var(--editorColor);
}
.soft {
  fill: var(--editorColor30);
}
.accent,
.core {
  fill: var(--mc-ui-accent, var(--themeColor));
}
.tick {
  fill: none;
  stroke: var(--editorBgColor);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.code {
  fill: var(--themeColor10);
}
.token,
.flow {
  fill: none;
  stroke: var(--mc-ui-accent, var(--themeColor));
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* One authored moment: the page settles out of the core. The resting state is fully drawn. */
.page {
  animation: page-settle 700ms cubic-bezier(0.16, 1, 0.3, 1);
}
.core {
  transform-origin: 220px 66px;
  animation: core-turn 700ms cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes page-settle {
  from {
    opacity: 0.2;
    transform: translateX(-14px);
  }
}
@keyframes core-turn {
  from {
    transform: rotate(-90deg) scale(0.7);
  }
}
@media (prefers-reduced-motion: reduce) {
  .page,
  .core {
    animation: none;
  }
}
</style>
