# DSC 106 final project plan

Updated: December 1, 2026

## Core story

Explore how projected warming differs across regions and seasons, revealing what a global average hides. Move from a global map to latitude comparisons and a closer look at the contiguous United States. Use linked visuals, concise annotations, and guided scrolling before inviting free exploration.

## Data and interpretation

- Model: ACCESS-CM2, realization r1i1p1f1, CMIP6 monthly near-surface air temperature (tas).
- Scenario: SSP2-4.5.
- Baseline: simulated historical climate during 1995–2014.
- Future comparison: projected climate during 2081–2100.
- Calculate each period mean using monthly temperatures weighted by days per month, then subtract baseline from future.
- Global and latitude-band averages include land and ocean and use cosine-of-latitude area weights.
- Six latitude bands each span 30 degrees. They do not have equal surface areas.
- Findings describe one model realization under one scenario, not observations, a model ensemble, or a certain forecast.

## Agreed idea: hottest places versus fastest warming

Highlight the equator and both polar regions to help readers distinguish absolute temperature from temperature change. Frame this as a question: “Are the hottest places also warming the fastest?”

- Add a clearly labeled equator and geographic reference labels for the North and South Poles on the global map, with a layout that remains readable on mobile.
- Connect those references to the existing low-latitude and high-latitude bands and linked chart.
- Explain that a place can have a colder baseline climate while experiencing a larger temperature increase.
- Use our calculated values to compare northern high latitudes with equatorial regions across annual and seasonal views.
- Keep hemispheres distinct: do not imply the two polar regions warm equally.
- Describe 60–90°N as northern high latitudes, rather than treating its regional average as a measurement at the North Pole.
- Our 0–30° bands are broad regions, not the equator itself or the exact tropics. Define any new equatorial/tropical region explicitly before calculating its summary.
- Current maps encode warming only. If we visually compare how hot places are, export and label actual baseline or future mean temperatures separately; never infer absolute heat from the warming colors.
- Implemented December 1: labeled equator and poles, a distinction between warming colors and absolute heat, and annual comparisons using our existing 30-degree bands. A direct comparison of absolute temperatures remains planned and requires another export.

## Implemented

- Notebook analysis and validated annual/seasonal map and latitude-band JSON exports.
- Warming-themed webpage with model, scenario, baseline, methods, and prototype reflections.
- Equal Earth global map with land and ocean coverage, seasonal switching, map tooltips, and latitude selection.
- Linked latitude comparison chart and five-step scrolling narrative.
- Manual exploration with Resume story, keyboard support, and compact-screen Previous/Next navigation.
- Contiguous US area map with seasonal switching and state boundaries.

## Remaining work

1. Extend the equator/poles comparison with absolute temperatures if retained in scope; existing warming comparisons and map reference labels are implemented.
2. Add regional time trends, retaining annual variation alongside any clearly labeled smoothing.
3. Export additional comparison periods and implement time-period exploration if retained in the final scope.
4. Refine annotations, responsive presentation, and the final takeaway after team/course-staff feedback.
5. Prepare the demo video and final deliverables against the course requirements.

## Version preservation

- Current development branch at the time of writing: prototype2.
- Previous prototype preserved on jshiu004/prototype at commit 864311a.
- Keep this file current as team decisions change. Check actual Git and deployment state rather than assuming these branch details stay current.
