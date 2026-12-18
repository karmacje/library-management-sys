Here is a complete summary of the **LKKS Library Books** spreadsheet, including its tabs, row counts, and overall structure.

---

1\. Overall Structure & Layout

The workbook uses a **side-by-side multi-table layout** across all 3 tabs. Instead of placing all books in one vertical list, each genre has its own 5-column table separated by a single blank spacer column (F, L, R, X).

> Every genre table follows the exact same 2-row header structure, with data starting on **Row 3**:

> * **Row 1:** Merged 5-column title banner showing the **Genre / Category**.
> * **Row 2:** Standardized column headers: BOOK ID, BOOK TITLE, AUTHOR, PUBLISHER, COPIES.

> ---

> 2\. Tab-by-Tab Breakdown**Tab 1: 3 GENRE NON FICTION**  *(Note: tab name has a trailing space)*

> * **Sheet Grid Size:** 10,501 rows × 22 columns
> * **Tables (3 Genres):**

| Genre / Category | Range | Total Rows (incl. 2 headers) | Data Rows (Row 3+) |
| :---- | :---- | :---- | :---- |
| **Biography, History & Society** *(Biography, History, Journalism, Religion & Spirituality)* | A1:E828 | 828 | 826 |
| **Self-Help, Lifestyle & Practical** *(Travel, Self-Help, Business, Cookbook, Magazine)* | G1:K808 | 808 | 806 |
| **Education, Science, Arts & Literature** *(Arts, Textbooks, Reference, Science & Technology, Essay & Poem)* | M1:Q1273 | 1,273 | 1,271 |

> ---

> **Tab 2: 3 GENRE CHILDRENS BOOK** *(Active Tab)*

> * **Sheet Grid Size:** 3,502 rows × 26 columns
> * **Tables (3 Genres):**

| Genre / Category | Range | Total Rows (incl. 2 headers) | Data Rows (Row 3+) |
| :---- | :---- | :---- | :---- |
| **Early Children's Books** | A1:E1641 | 1,641 | 1,639 |
| **Children's Fiction** | G1:K2003 | 2,003 | 2,001 |
| **Children's Non-Fiction** | M1:Q1002 | 1,002 | 1,000 |

> ---

> **Tab 3: 4 GENRE FICTION**

> * **Sheet Grid Size:** 1,497 rows × 34 columns
> * **Tables (5 Genres):** *(Note: Despite the tab name, there are 5 separate genre blocks)*

| Genre / Category | Range | Total Rows (incl. 2 headers) | Data Rows (Row 3+) |
| :---- | :---- | :---- | :---- |
| **Speculative Fiction** *(Fantasy, Sci-Fi, Horror, Supernatural)* | A1:E612 | 612 | 610 |
| **Literary & Historical Fiction** *(Literary, Historical)* | G1:K612 | 612 | 610 |
| **Genre Fiction** *(Mystery, Thriller, Romance)* | M1:Q678 | 678 | 676 |
| **Manga** | S1:W144 | 144 | 142 |
| **Graphics** | Y1:AC1002 | 1,002 | 1,000 |

> ---

> 3\. Key Observations & Data Notes

> * **Pre-numbered BOOK IDs:** Several tables have pre-filled sequential BOOK ID numbers even where book details haven't been entered yet (for example, in 3 GENRE CHILDRENS BOOK, G1708:G2003 contains IDs 1705–2000 with empty title, author, publisher, and copy columns).
> * **Incomplete Columns & Gap Rows:** In 3 GENRE CHILDRENS BOOK, PUBLISHER and COPIES are mostly blank in *Early Children's Books* and *Children's Fiction* (whereas *Children's Non-Fiction* has PUBLISHER filled in). There are also occasional rows with a BOOK ID but no title/author (e.g., Row 134 in A:E, and Rows 65 and 133 in G:K).
> * **Recommendations if you plan to analyze or manage this data:**
  * **Consolidate into a single master table** with an added Category / Genre column if you want to easily sort, filter, search across all books, or build summary counts/pivot tables—side-by-side tables make filtering one genre affect the row visibility of the neighboring genres.
  * **Clean up minor naming inconsistencies**, such as removing the trailing space in 3 GENRE NON FICTION and updating 4 GENRE FICTION to reflect its 5 genres.