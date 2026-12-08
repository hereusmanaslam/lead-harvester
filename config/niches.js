// Niches muunoob studios can credibly pitch (web/app/e-commerce, automation/CRM,
// branding & graphic design, video/social). Each must be a real, local SMB type
// with findable contact emails. Edit freely — `id` is the stable key used in
// the coverage matrix, so don't rename ids without clearing state/coverage.json.
//
// Order = priority. The three niches backed by real muunoob case studies lead
// the queue, because the pitch is strongest where we have proven work:
//   - independent-bookstores -> Gulistan-e-Kutub (e-commerce bookstore)
//   - real-estate            -> PropertyInn (property/portfolio platform)
//   - events-florists-photographers -> vFairs (event management platform)
//
// `search` terms are hints for the /harvest-leads skill's WebSearch queries;
// they get combined with the active region (e.g. "<term> in Los Angeles, CA").
export const niches = [
  {
    id: "independent-bookstores",
    label: "Independent bookstores & publishers",
    caseStudy: "Gulistan-e-Kutub (e-commerce bookstore)",
    search: ["independent bookstore", "used bookstore", "local publisher"],
  },
  {
    id: "real-estate",
    label: "Real estate agencies / brokerages",
    caseStudy: "PropertyInn (property/portfolio platform)",
    search: ["real estate agency", "real estate brokerage", "realtor office"],
  },
  {
    id: "events-florists-photographers",
    label: "Event venues, florists & photographers",
    caseStudy: "vFairs (event management platform)",
    search: ["event venue", "wedding venue", "florist", "wedding photographer"],
  },
  {
    id: "cafes-bakeries",
    label: "Cafés, coffee shops & bakeries",
    search: ["coffee shop", "café", "artisan bakery"],
  },
  {
    id: "restaurants",
    label: "Restaurants",
    search: ["independent restaurant", "family restaurant", "bistro"],
  },
  {
    id: "boutiques-retail",
    label: "Boutiques & specialty retail",
    search: ["clothing boutique", "gift shop", "home decor store", "specialty retail"],
  },
  {
    id: "salons-spas",
    label: "Salons, spas & barbershops",
    search: ["hair salon", "day spa", "barbershop"],
  },
  {
    id: "fitness-studios",
    label: "Gyms, yoga & fitness studios",
    search: ["yoga studio", "boutique gym", "pilates studio", "crossfit gym"],
  },
  {
    id: "dental-aesthetic-clinics",
    label: "Dental & medical/aesthetic clinics",
    search: ["dental clinic", "med spa", "aesthetic clinic", "dermatology clinic"],
  },
  {
    id: "law-accounting",
    label: "Law firms & accounting practices",
    search: ["law firm", "accounting firm", "CPA office", "tax practice"],
  },
  {
    id: "home-services",
    label: "Home services (interior design, contractors, landscaping)",
    search: ["interior design studio", "general contractor", "landscaping company"],
  },
];

export const nicheIds = niches.map((n) => n.id);
export function nicheById(id) {
  return niches.find((n) => n.id === id) || null;
}
