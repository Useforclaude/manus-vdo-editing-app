# AI Provider Integration Research

## Decision summary

The app needs three distinct connection patterns, rather than one universal “API key” field.

| Pattern | Appropriate use | Required configuration |
| --- | --- | --- |
| Built-in multimodal AI | Default footage analysis and structured EDL generation | No user-supplied provider credential in the app |
| OpenAI-compatible API | OpenRouter, Z.ai/ZCode compatible endpoint, 9Router gateway, self-hosted service | Display name, base URL, model IDs, API key or headers, plus capability check |
| OAuth | Provider explicitly gives the app an OAuth/PKCE integration flow | Provider-specific authorization URL, callback/PKCE state, encrypted token storage, renewal/error handling |
| Local agent bridge | OpenCode/9Router running on the operator’s computer | A local companion bridge polls the app; the public web app must never call `localhost` in the user’s browser |
| MCP adapter | An explicit remote MCP server owned/configured by the user | Transport URL, auth model, tools/capabilities allowlist; not access to the user’s personal Manus MCP tools |

## OpenRouter

OpenRouter documents a standard OpenAI-compatible endpoint at `https://openrouter.ai/api/v1`, bearer API-key authentication, and a Models endpoint. Its OAuth documentation supports PKCE: redirect a user to `/auth`, receive the code at an app callback, and exchange it at `POST /api/v1/auth/keys` for a user-controlled API key. This makes OpenRouter the first OAuth provider suitable for a dedicated connection flow in the web app.

OpenRouter supports text, image and PDF input according to its FAQ, but that FAQ does not promise direct video-file analysis. The app must therefore capability-check the selected model and use the built-in multimodal provider or extracted video frames where direct video support is absent.

Sources:
- https://openrouter.ai/docs/guides/overview/auth/oauth
- https://openrouter.ai/docs/api_reference/authentication
- https://openrouter.ai/docs/quickstart
- https://openrouter.ai/docs/faq

## OpenCode

OpenCode is a local coding agent rather than a hosted general model API. It supports many upstream model providers, API keys, and selected OAuth flows. Its `opencode serve` mode exposes a local OpenAPI endpoint by default on `127.0.0.1`; it supports basic-auth protection through `OPENCODE_SERVER_PASSWORD`.

The production web app must not call the user’s `localhost` endpoint directly. The safe design is an opt-in local companion bridge on the same computer as OpenCode. The bridge polls the web app, calls the local OpenCode server with a scoped workflow request, and posts only accepted structured analysis/EDL results back. OpenCode is better suited to orchestration and coding-style agents than as the primary raw video inference service.

Sources:
- https://opencode.ai/docs/
- https://opencode.ai/docs/providers/
- https://opencode.ai/docs/server/
- https://opencode.ai/docs/models/

## 9Router

9Router identifies itself as a local smart gateway with an OpenAI-compatible endpoint, normally `http://localhost:20128/v1`. Its docs say it can connect upstream providers by OAuth, API key, or other supported account mechanisms and expose routing/fallback. Use it only through the same local-companion pattern as OpenCode, or through a carefully secured server deployment owned by the operator; do not point a public cloud web app at `localhost`.

Its public documentation includes claims concerning subscription routing and compatibility. The product should not rely on any subscription-derived API path unless the subscriber’s provider terms explicitly permit that usage. The system should prefer documented API/OAuth methods and provide a bring-your-own-endpoint compatibility test.

Sources:
- https://9router.com/
- https://github.com/decolua/9router

## ZCode / Z.ai

ZCode is a desktop coding client. Z.ai documents OpenAI-compatible APIs, including `https://api.z.ai/api/paas/v4/` for general API resource packages and a different coding-plan endpoint. It also documents account-binding flows within ZCode. For this product, use direct documented Z.ai API credentials or a supported OAuth flow—not the desktop client session itself. A custom provider form must let the operator choose the protocol, base URL, and model ID because coding-plan and general endpoints differ.

Sources:
- https://zcode.z.ai/en/docs/configuration
- https://docs.z.ai/guides/develop/openai/python
