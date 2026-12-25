module.exports = {
  preset: "@medusajs/test-utils",
  transform: {
    "^.+\\.[jt]s$": [
      "@swc/jest",
      {
        jsc: {
          parser: { syntax: "typescript", decorators: true },
          target: "es2021",
        },
      },
    ],
  },
  testMatch: [
    "**/src/**/__tests__/**/*.spec.ts",
    "**/integration-tests/**/*.spec.ts",
  ],
  testPathIgnorePatterns: ["/node_modules/", "/.medusa/"],
}
