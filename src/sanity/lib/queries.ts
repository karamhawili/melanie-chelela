import { defineQuery } from "next-sanity";

// `cardImage` etc. are selected without a nested projection — a plain
// object field returns its raw value (asset ref + alt + hotspot/crop)
// as-is, which is exactly what resolveImageUrl()/urlFor() need.
const PROJECT_CARD_FIELDS = /* groq */ `
  title,
  displayTitle[]{ text, style, size },
  "slug": slug.current,
  tag,
  location,
  area,
  year,
  order,
  cardImage,
  cardCaptionFig,
  cardCaptionLabel,
  description
`;

export const PROJECTS_QUERY = defineQuery(/* groq */ `
  *[_type == "project"] | order(order asc) {
    ${PROJECT_CARD_FIELDS}
  }
`);

export const PROJECT_SLUGS_QUERY = defineQuery(/* groq */ `
  *[_type == "project"]{ "slug": slug.current }
`);

// A project in full: the card fields plus its case study.
const PROJECT_DETAIL_FIELDS = /* groq */ `
  ${PROJECT_CARD_FIELDS},
  seoTitle,
  seoDescription,
  pageBuilder[]{
    ...,
    // Plans are contain-fitted, never cropped, so each frame needs the
    // drawing's real proportions to size itself around a portrait PNG.
    // A PDF plate carries no dimensions in Sanity — the browser measures
    // page one — so it only needs the asset URL to fetch.
    _type == "plansBlock" => {
      plans[]{
        ...,
        _type == "plate" => {
          "aspectRatio": image.asset->metadata.dimensions.aspectRatio
        },
        _type == "pdfPlate" => {
          "url": file.asset->url
        }
      }
    }
  }
`;

export const PROJECT_BY_SLUG_QUERY = defineQuery(/* groq */ `
  *[_type == "project" && slug.current == $slug][0]{
    ${PROJECT_DETAIL_FIELDS}
  }
`);

// The whole portfolio in one go, for the owner's PDF export
// (src/app/api/admin/portfolio/route.ts). Settings are listed explicitly for
// the same reason as SITE_SETTINGS_QUERY below: the gate password stays out.
export const PORTFOLIO_EXPORT_QUERY = defineQuery(/* groq */ `
  {
    "projects": *[_type == "project"] | order(order asc) {
      ${PROJECT_DETAIL_FIELDS}
    },
    "settings": *[_id == "siteSettings"][0]{
      wordmark,
      footerCopyright,
      footerCoordinates,
      inquireEmail,
      inquireAddress,
      projectCounterTotal
    }
  }
`);

export const HOME_PAGE_QUERY = defineQuery(/* groq */ `
  *[_id == "homePage"][0]{ ... }
`);

export const WORKS_PAGE_QUERY = defineQuery(/* groq */ `
  *[_id == "worksPage"][0]{ ... }
`);

// Fields are listed explicitly (not `...`) so the gate password never rides
// along into page data. The gate reads it separately via src/lib/sitePassword.ts.
export const SITE_SETTINGS_QUERY = defineQuery(/* groq */ `
  *[_id == "siteSettings"][0]{
    wordmark,
    footerCopyright,
    footerCoordinates,
    inquireEmail,
    inquireAddress,
    projectCounterTotal
  }
`);
