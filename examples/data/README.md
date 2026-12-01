# Example tables

Results tables behind the site's "Surveys & data" examples, one row per word
and cloud: `cloud,word,weight,category,color` (the baby names say `count`
instead of `weight`). They load like any .csv you drop on the site or give the
command line; see "Data that isn't text" in the main README.

| File | What | Weight | Source | License |
| --- | --- | --- | --- | --- |
| `cuisines.csv` | Ingredients of six regions' recipes | Share of the region's recipes that use the ingredient | Ahn, Ahnert, Bagrow & Barabási, [Flavor network and the principles of food pairing](https://www.nature.com/articles/srep00196), *Scientific Reports* 2011 | CC BY 4.0 |
| `baby-names.csv` | The 200 most common US girls' and boys' names, every 20 years from the 1910s to the 2010s (2010s = 2010–2017) | Babies given the name | [US Social Security Administration](https://www.ssa.gov/oact/babynames/limits.html), via the CRAN `babynames` package | Public domain |
| `developers.csv` | Technologies six kinds of developers use | Share of the role's respondents using it | [Stack Overflow Developer Survey 2026](https://survey.stackoverflow.co/) | ODbL 1.0: this table is a derived database under the same license |
| `dataviz-tools.csv` | Tools people who make data visualizations use, by role | Share of the role's respondents using it | [Data Visualization Society, 2020 community survey](https://github.com/data-visualization-society/data_visualization_survey) | Unlicense (public domain) |

How they were made, briefly:

- **Categories and colors** are ours: kinds of ingredient, technology or tool,
  and for the names the decade (of the six shown) in which the name had its
  largest share of that sex's births.
- **cuisines.csv**: two-word cheeses are shortened ("parmesan cheese" is
  "parmesan"), except "cream cheese".
- **baby-names.csv**: rows are ordered so the clouds come out the girls' six
  decades, then the boys', and the legend in time order.
- **developers.csv**: package managers and build tools are left out; "Data &
  AI" is data scientists and AI/ML engineers.
- **dataviz-tools.csv**: roles are the survey's job roles, plus academics
  (from "Academic/Teacher"). Flourish, Datawrapper and a few others were
  write-ins, not options to tick, so they're undercounted.
