# Gestalt helps through files and Loot boxes; Mordecai never depends on calling it

The app's Copilot Studio connector can't run agents built on Gestalt's harness, so Mordecai never calls Gestalt directly. Gestalt reads a rulebook Mordecai writes and keeps current (features, terms, file formats, privacy rules), and leaves suggestions as Loot boxes in a file the manager claims or tosses. Everything Gestalt produces is untrusted input: it's capped, cleaned, checked against the roster, and only takes effect when the manager claims it.

## Amendment, 2026-12-09: an optional chat, only where an organization has its own Gestalt

Nothing in the app needs an answer from Gestalt. The **Ask Gestalt** chat is only an attempt, offered where an organization has its own Gestalt (named in `gestalt.config.json`) and added the Copilot Studio connector (a default install doesn't, because Copilot Studio is the one connector not on Microsoft's default allowed list). When the call is refused, the panel says so and hands over to Microsoft 365 Copilot. The limit is the Copilot Studio connector's, not apps' in general: the connector can't call agents built on the Microsoft Copilot harness, or agents kept in another environment, and Microsoft documents a call with the Manager's own sign-in, which the On this computer route (#94) can use. The ADR's full rewrite comes with that route.
