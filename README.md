# Beyond the Average

An interactive D3 climate atlas for DSC 106. Follow three globe views, explore a linked Equal Earth map and latitude-by-season heatmap, and explore annual warming on a rotating surface. This edition builds on the [team project](https://github.com/jshiu004/dsc106-finalproject) and integrates the team's latitude-by-year surface.

[Open the atlas](https://1willshine.github.io/dsc106-polar-warming-atlas/) · [Compare latitudes](https://1willshine.github.io/dsc106-polar-warming-atlas/#bands)

## Run locally

From the repository root run `python3 -m http.server 8000` and open [the local site](http://localhost:8000/). The visualization uses bundled D3 and JSON. GitHub Pages serves the root of the main branch without a build step.

## Data and scope

The globe and heatmap compare 2081–2100 with 1995–2014 in ACCESS-CM2 under SSP2-4.5. Band means include land and ocean with cosine-of-latitude weights. The surface shows annual changes from 2015 to 2100 relative to each latitude's historical average. Temperature change measures warming. Assessing a community's adaptive capacity would require additional evidence.

The original analysis is in [main.ipynb](main.ipynb). The plotted data, source metadata, and place index are in [data](data/), with preparation scripts in [tools](tools/) and [scripts](scripts/). Place names and coordinates are from GeoNames (CC BY 4.0). Boundary and library credits are in the site's methods section and [vendor](vendor/).
