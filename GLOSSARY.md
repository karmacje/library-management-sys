# Library Cataloging

A library records books and their copy counts in a shared catalog.

## Language

**Catalog**:
The library's shared collection of **Book** records, maintained by its staff.
_Avoid_: Personal catalog, user catalog

**Book**:
A catalog entry identified by its title, author, and publisher, with a **Copies** count and no separate edition or individual-copy records.
_Avoid_: Edition record, individual copy record

**Copies**:
The number of physical books represented by a **Book** entry. A newly recognized book starts at one; each additional matching scan increases the count.
_Avoid_: Separate edition, accession record

## Release editions

**Open-Source Edition**:
The restricted public distribution of the book-scanning application, limited to five staged books and excluding production-scale import and production cloud-sync configuration.
_Avoid_: Production demo, production deployment

**Production Edition**:
The full library application, supporting the shared **Catalog**, legacy bulk import, and batches beyond the **Open-Source Edition** limit.
_Avoid_: Open-source mode, capped edition

**Feature Containment**:
The release boundary that keeps **Production Edition** capabilities unavailable in the **Open-Source Edition**.
_Avoid_: Hidden menu only

**Production Separation**:
The isolation of the **Open-Source Edition** from the **Production Edition**'s credentials, deployment configuration, and cloud resources.
_Avoid_: Shared production environment
