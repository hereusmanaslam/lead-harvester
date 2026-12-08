// Prioritized region queue — US first, California metros first (our current
// leads are CA), then outward across the US, then (future phase) other
// countries. Order matters: the coverage cursor walks this list top-to-bottom.
// Edit/extend freely; `id` is the stable key in the coverage matrix.
export const regions = [
  // --- California first (we already have CA leads; keep expanding here) ---
  { id: "los-angeles-ca", label: "Los Angeles, CA", country: "US" },
  { id: "sf-bay-area-ca", label: "San Francisco Bay Area, CA", country: "US" },
  { id: "san-diego-ca", label: "San Diego, CA", country: "US" },
  { id: "sacramento-ca", label: "Sacramento, CA", country: "US" },

  // --- Other large US metros, roughly by market size ---
  { id: "austin-tx", label: "Austin, TX", country: "US" },
  { id: "dallas-tx", label: "Dallas–Fort Worth, TX", country: "US" },
  { id: "houston-tx", label: "Houston, TX", country: "US" },
  { id: "new-york-ny", label: "New York City, NY", country: "US" },
  { id: "chicago-il", label: "Chicago, IL", country: "US" },
  { id: "miami-fl", label: "Miami, FL", country: "US" },
  { id: "orlando-fl", label: "Orlando, FL", country: "US" },
  { id: "atlanta-ga", label: "Atlanta, GA", country: "US" },
  { id: "seattle-wa", label: "Seattle, WA", country: "US" },
  { id: "denver-co", label: "Denver, CO", country: "US" },
  { id: "phoenix-az", label: "Phoenix, AZ", country: "US" },
  { id: "boston-ma", label: "Boston, MA", country: "US" },
  { id: "philadelphia-pa", label: "Philadelphia, PA", country: "US" },
  { id: "portland-or", label: "Portland, OR", country: "US" },
  { id: "nashville-tn", label: "Nashville, TN", country: "US" },
  { id: "minneapolis-mn", label: "Minneapolis, MN", country: "US" },

  // --- Second expansion: next-tier US metros (added after first 20-metro matrix completed) ---
  { id: "san-antonio-tx", label: "San Antonio, TX", country: "US" },
  { id: "charlotte-nc", label: "Charlotte, NC", country: "US" },
  { id: "columbus-oh", label: "Columbus, OH", country: "US" },
  { id: "jacksonville-fl", label: "Jacksonville, FL", country: "US" },
];

export const regionIds = regions.map((r) => r.id);
export function regionById(id) {
  return regions.find((r) => r.id === id) || null;
}
