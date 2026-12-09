# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Public visitors search the plant repository without signing in.
- Signed-in contributors propose edits to plant records.
- The project owner acts as the service manager and reviews submissions in the admin panel.

## Product Purpose

Publish a searchable plant repository that accepts community corrections and keeps the published records under administrator review.

## Capabilities and Constraints

- Public visitors can search plant records. Signed-in contributors can propose plant edits.
- Every contribution goes to the admin panel for review before it can be applied to the published record.
- Keep published plant records and edit contributions in one PostgreSQL database, in separate schemas. Export both datasets as CSV and JSON.
- Add English language support in a future release.
