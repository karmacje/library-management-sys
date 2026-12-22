# Open-source feature containment and production separation

## Requirement source and current status

The PRD's sections 2.1 and 3.2 describe the Open-Source Edition and its separation from production. These concepts were absent from the glossary and are now recorded there.

The user previously approved deferring the open-source distribution and five-book cap. They remain outside spec #1 and its 19 implementation tickets. Documenting these requirements does not reinstate them in the current MVP, implement the feature, or authorize editing the published issues.

The user explicitly reconfirmed this deferral after reviewing the release-edition documentation: implement the Open-Source Edition only after the current MVP, and leave all existing 19 tickets and their dependencies unchanged.

## Preserved release requirements

| Behavior | Open-Source Edition | Production Edition |
| --- | --- | --- |
| Release flag | NEXT_PUBLIC_OPEN_SOURCE_MODE=true | NEXT_PUBLIC_OPEN_SOURCE_MODE=false (default) |
| Staging limit | Five books per active queue/session | No open-source five-book cap |
| Additional captures/uploads at the limit | Disabled with a clear cap indicator | Available within operational resource limits |
| Legacy high-volume import | Excluded or guarded against access | Available under the approved Admin permissions |
| Queueing beyond the five-book cap | Unavailable | Available |
| Cloud configuration | Isolated distribution configuration, without production credentials/resources | Authorized shared library configuration |
| Build/deployment | Separate release profile/build target; a dedicated branch is an option named in the PRD | Main production deployment profile |

Feature containment must apply at the build/route/server boundaries where relevant, not just through hidden navigation. The public release flag selects behavior; it is not an authorization mechanism or a place to store secrets. Keep each distribution's environment configuration, secrets, and deployment pipeline isolated.

## Reconciliation with later approved decisions

- The PRD's five-book release cap is different from an AI request chunk size. The approved Production Edition processes up to six items per request, superseding the PRD's original five-item processing chunks.
- If the Open-Source Edition is later implemented, its five-item queue cap naturally bounds requests to five or fewer items. It must not reduce the Production Edition's approved six-item chunk size.
- The original PRD mentions Zustand/IndexedDB staging. Later decisions superseded durable image staging with temporary in-memory images and lightweight text recovery. Recording release editions does not restore durable cover-image storage.
- The PRD mentions production multi-tenant cloud sync. The approved MVP is one shared library with invited Admin/Staff membership, not a public multi-tenant SaaS platform. This release requirement does not expand that scope.
- No open-source branch/build profile, release-flag module, five-book guardrail, or distribution-specific server/route restrictions have been implemented by this documentation update.

If this feature moves into the current MVP, explicitly amend the scope/spec and plan its implementation and isolation tests before changing code or published ticket dependencies.
