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
