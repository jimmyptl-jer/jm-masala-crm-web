# Docs

| Where | What |
|---|---|
| [TESTING.md](TESTING.md) | How the end-to-end tests (`e2e/`, Playwright) and the API unit tests run |
| [DEPLOY-ORACLE.md](DEPLOY-ORACLE.md) | Deploying the app |
| `jm-masala-crm-api/docs/API.md` | Every API route this app calls, with its rules. The routes the app treats as live are listed in `src/lib/config.ts` (`LIVE_ROUTES`); keep the two in step. |
| `jm-masala-crm/docs/` | The business rules shared by the app and the API: DOMAIN-SPEC, QUOTE-LIFECYCLE, QUOTE-DOCUMENT, PARTNERS, UI-SCREENS (the screen definitions), PRODUCT-MODEL-PROPOSAL |

UI rules: follow `DESIGN_SYSTEM.md` in the JM workspace; never hard-code colours in components, use the tokens.
A code comment that names `docs/UI-SCREENS.md`, `docs/QUOTE-LIFECYCLE.md` or another business document means the `jm-masala-crm` repo.
