# Repository Guidelines

## Project Structure & Module Organization

`foodmap-web/` is a no-build Vue 3 frontend with a hash router. Its entry point is `index.html`; application code lives in `js/`, shared styles in `css/app.css`, and local images plus mappings in `assets/food/`. `foodmap-server/` is the Java 17 Spring Boot service. Production code is under `src/main/java/com/foodmap/{api,security,domain,state}`, resources are in `src/main/resources`, and JUnit tests are in `src/test/java`. Maven also packages the web directory as static content. Treat `food-discovery-recommendation-spec 1.2.md` as the behavior contract. `foodmap-data/` and Maven `target/` directories are generated and must stay untracked.

## Build, Test, and Development Commands

- `cd foodmap-server; mvn spring-boot:run` starts the API and serves the web app at `http://localhost:8080`.
- `mvn test` runs the Spring Boot/JUnit 5 suite.
- `mvn --% -Dsurefire.useFile=false test` is the PowerShell fallback when Windows locks Surefire report files.
- From `foodmap-web/`, run `node smoke-test.js` and `node smoke-interactions.js`. These require an externally installed `jsdom` exposed through `NODE_PATH`; this repository has no npm build.
- Open `foodmap-web/index.html` directly for a mock-data-only preview.

## Coding Style & Naming Conventions

Match nearby code. Use PascalCase for Java types and camelCase for methods, fields, and test methods. Browser JavaScript uses strict-mode IIFEs, semicolons, and two-space indentation; Node helper scripts use `const`, `async`, and two spaces. Keep reusable CSS tokens in `css/app.css`. Preserve entity ID patterns such as `r1`, `d1`, and `g1`. No formatter or linter is configured, so review diffs for accidental reformatting.

## Testing Guidelines

Name Java test classes `*Test.java` and use descriptive camelCase test names. Add behavioral coverage for changes to APIs, RBAC, persistence, recommendations, or state migration. Update both frontend smoke scripts when routes or interactions change. There is no configured coverage threshold; PRs should report the exact commands and results used.

## Commit & Pull Request Guidelines

Prefer short, imperative English subjects with the observed lowercase prefix, for example `fix: reject anonymous review writes`; common prefixes are `feat:`, `fix:`, and `restore:`. Keep PRs focused, describe affected modules and validation, link issues when applicable, include screenshots for UI changes, and call out schema, configuration, or security impact.

## Security & Documentation

Set `FOODMAP_JWT_SECRET` outside demo environments. Never commit real secrets, runtime H2 data, or build output. Behavior, API, data, or UI changes must keep tests, the root README, and the specification synchronized. Asset changes must also update `assets/food/catalog.json` and `assets/food/ATTRIBUTION.md`.
