## MODIFIED Requirements

### Requirement: Background receipt upload
After a fill-up is saved, a chosen receipt SHALL be uploaded with `PUT /api/fill-ups/{id}/receipt`, outside the page's lifecycle so it survives navigation. While any upload is in flight, leaving or reloading the site SHALL trigger the browser's "leave site?" prompt. Success SHALL show "Receipt uploaded". Final failure SHALL show, until dismissed, "Receipt upload failed: {message}. You can re-attach it from the fill-up's edit page."

#### Scenario: Navigate during upload
- **WHEN** a person saves a fill-up with a receipt and opens the dashboard at once
- **THEN** the upload carries on and "Receipt uploaded" appears when it finishes
