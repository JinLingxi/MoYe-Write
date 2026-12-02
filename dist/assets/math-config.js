let finishMathLoading;
window.MoyeMathReady = new Promise((resolve) => {
  finishMathLoading = resolve;
});

window.addEventListener("error", (event) => {
  if (event.target?.id === "MathJax-script") finishMathLoading(false);
}, true);

window.MathJax = {
  loader: {
    load: ["input/tex", "output/svg", "[tex]/mhchem"],
    failed: (error) => {
      console.error("MathJax could not start", error);
      finishMathLoading(false);
    },
  },
  startup: {
    typeset: false,
    ready() {
      MathJax.startup.defaultReady();
      MathJax.startup.promise.then(() => finishMathLoading(true), () => finishMathLoading(false));
    },
  },
  tex: { packages: ["base", "ams", "mhchem"], maxBuffer: 12000 },
  svg: { fontCache: "none" },
};
