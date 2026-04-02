const PACKAGE_SRC = String.raw`^packages/[^/]+/src/`;
const SERVICE_ROOT = String.raw`^packages/[^/]+/src/services/`;
const SERVICE_INTERFACES = String.raw`^packages/[^/]+/src/services/interfaces/`;
const SERVICE_IMPLS = String.raw`^packages/[^/]+/src/services/impls/`;
const SERVICE_UTILS = String.raw`^packages/[^/]+/src/services/utils/`;
const PACKAGE_ENTRYPOINT = String.raw`^packages/[^/]+/src/index\.ts$`;

const SERVICE_INTERFACE_ALLOWED_LOCAL_TARGETS = String.raw`^packages/[^/]+/src/(types\.ts|runtime-matcher\.ts|services/interfaces/|services/utils/)`;
const SERVICE_IMPL_ALLOWED_LOCAL_TARGETS = String.raw`^packages/[^/]+/src/(types\.ts|runtime-errors\.ts|runtime-matcher\.ts|services/interfaces/|services/impls/|services/utils/)`;
const SERVICE_UTIL_ALLOWED_LOCAL_TARGETS = String.raw`^packages/[^/]+/src/(types\.ts|services/utils/)`;

export default {
  forbidden: [
    {
      name: "no-circular-dependencies",
      comment:
        "Keep the source graph acyclic so service boundaries stay maintainable.",
      severity: "error",
      from: {
        path: PACKAGE_SRC,
      },
      to: {
        circular: true,
      },
    },
    {
      name: "no-service-to-entrypoint-imports",
      comment:
        "Services must not depend on package entrypoints because that creates architectural backedges.",
      severity: "error",
      from: {
        path: SERVICE_ROOT,
      },
      to: {
        path: PACKAGE_ENTRYPOINT,
      },
    },
    {
      name: "service-interfaces-local-dependencies",
      comment:
        "Service interfaces may depend only on shared contracts, service-local helpers, and sibling interfaces.",
      severity: "error",
      from: {
        path: SERVICE_INTERFACES,
      },
      to: {
        path: PACKAGE_SRC,
        pathNot: SERVICE_INTERFACE_ALLOWED_LOCAL_TARGETS,
      },
    },
    {
      name: "service-implementations-local-dependencies",
      comment:
        "Service implementations may depend only on interfaces, service utilities, sibling implementations, and approved shared runtime primitives.",
      severity: "error",
      from: {
        path: SERVICE_IMPLS,
      },
      to: {
        path: PACKAGE_SRC,
        pathNot: SERVICE_IMPL_ALLOWED_LOCAL_TARGETS,
      },
    },
    {
      name: "service-utils-local-dependencies",
      comment:
        "Service utilities must stay neutral and avoid depending on implementations, orchestration modules, or package entrypoints.",
      severity: "error",
      from: {
        path: SERVICE_UTILS,
      },
      to: {
        path: PACKAGE_SRC,
        pathNot: SERVICE_UTIL_ALLOWED_LOCAL_TARGETS,
      },
    },
  ],
  options: {
    doNotFollow: {
      path: String.raw`node_modules`,
    },
    exclude: String.raw`(^|/)(dist|coverage|node_modules|__tests__)(/|$)|\.d\.ts$`,
    tsConfig: {
      fileName: "tsconfig.json",
    },
  },
};
