module.exports = {
  forbidden: [
    // Keep future host code behind public package entry points.
    {
      name: "native-isolation",
      severity: "error",
      from: { path: "^packages/native/src/" },
      to: {
        pathNot:
          "^(packages/(native/src/|(contracts|core)/dist/index\\.js$)|node_modules/.*@simengr/)",
      },
    },
    {
      name: "browser-isolation",
      severity: "error",
      from: { path: "^packages/browser/src/" },
      to: {
        pathNot:
          "^packages/(browser/src/|(contracts|core|native)/dist/index\\.js$)",
      },
    },
    {
      name: "native-worker-only",
      severity: "error",
      from: {
        path: "^packages/browser/src/",
        pathNot: "^packages/browser/src/worker/",
      },
      to: { path: "^packages/native/" },
    },
    { name: "no-cycles", severity: "error", from: {}, to: { circular: true } },
    {
      name: "resolved-only",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: "contracts-isolated",
      severity: "error",
      from: { path: "^packages/contracts/src/" },
      to: { pathNot: "^packages/contracts/src/" },
    },
    {
      name: "portable-core",
      severity: "error",
      from: { path: "^packages/core/src/" },
      to: { pathNot: "^packages/(core/src/|contracts/dist/index\\.js$)" },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    doNotFollow: { path: "node_modules|/dist/" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "default"],
    },
  },
};
