
import { useMemo, useState } from "react";

type DemoTrip = {
  id: number;
  origin: string;
  destination: string;
  stops: string[];
  vehicle: string;
  capacity: string;
  departure: string;
  price: string;
  direction: string;
};

const demoTrips: DemoTrip[] = [
  {
    id: 1,
    origin: "Nairobi",
    destination: "Mombasa",
    stops: ["Nairobi", "Voi", "Mombasa"],
    vehicle: "Heavy commercial truck",
    capacity: "8,000 kg",
    departure: "Next available departure",
    price: "Request a quote",
    direction: "Outbound",
  },
  {
    id: 2,
    origin: "Nakuru",
    destination: "Nairobi",
    stops: ["Nakuru", "Naivasha", "Nairobi"],
    vehicle: "Medium cargo truck",
    capacity: "3,500 kg",
    departure: "Next available departure",
    price: "Request a quote",
    direction: "Outbound",
  },
  {
    id: 3,
    origin: "Nairobi",
    destination: "Eldoret",
    stops: ["Nairobi", "Nakuru", "Eldoret"],
    vehicle: "Covered lorry",
    capacity: "5,000 kg",
    departure: "Next available departure",
    price: "Request a quote",
    direction: "Outbound",
  },
  {
    id: 4,
    origin: "Mombasa",
    destination: "Nairobi",
    stops: ["Mombasa", "Voi", "Nairobi"],
    vehicle: "Curtain-side truck",
    capacity: "6,000 kg",
    departure: "Next available departure",
    price: "Request a quote",
    direction: "Return journey",
  },
];

export function PublicTripMarketplace() {
  const [origin, setOrigin] = useState("All locations");
  const [destination, setDestination] = useState("All locations");
  const [selectedTrip, setSelectedTrip] = useState<DemoTrip | null>(null);

  const locations = [
    "All locations",
    "Nairobi",
    "Mombasa",
    "Nakuru",
    "Eldoret",
  ];

  const filteredTrips = useMemo(
    () =>
      demoTrips.filter((trip) => {
        const matchesOrigin =
          origin === "All locations" || trip.origin === origin;

        const matchesDestination =
          destination === "All locations" ||
          trip.destination === destination;

        return matchesOrigin && matchesDestination;
      }),
    [origin, destination]
  );

  return (
    <section className="publicMarketplace" id="explore-trips">
      <div className="publicMarketplaceHeading">
        <div>
          <p className="eyebrow">THE TRIP MARKETPLACE</p>
          <h2>Find space for your next shipment.</h2>
          <p>
            Explore how available transport capacity could be discovered
            across routes in Kenya.
          </p>
        </div>
        <span className="demoDataBadge">SAMPLE TRIPS · DEMONSTRATION</span>
      </div>

      <div className="publicTripFilters">
        <label>
          <span>From</span>
          <select
            value={origin}
            onChange={(event) => setOrigin(event.target.value)}
          >
            {locations.map((location) => (
              <option key={location} value={location}>
                {location}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>To</span>
          <select
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
          >
            {locations.map((location) => (
              <option key={location} value={location}>
                {location}
              </option>
            ))}
          </select>
        </label>

        <button
          className="button buttonDark"
          type="button"
          onClick={() => {
            setOrigin("All locations");
            setDestination("All locations");
            setSelectedTrip(null);
          }}
        >
          Clear filters
        </button>
      </div>

      <div className="publicTripResults">
        <div className="publicTripResultsHeading">
          <h3>Available trip examples</h3>
          <span>{filteredTrips.length} trips shown</span>
        </div>

        {filteredTrips.length > 0 ? (
          <div className="publicTripGrid">
            {filteredTrips.map((trip) => (
              <article className="publicTripCard" key={trip.id}>
                <div className="publicTripCardTop">
                  <span className="publicTripType">{trip.direction}</span>
                  <span className="publicTripDemo">DEMO</span>
                </div>

                <div className="publicTripRoute">
                  <div>
                    <span>FROM</span>
                    <strong>{trip.origin}</strong>
                  </div>
                  <span className="publicTripArrow">→</span>
                  <div>
                    <span>TO</span>
                    <strong>{trip.destination}</strong>
                  </div>
                </div>

                <div className="publicTripStops">
                  {trip.stops.join("  ·  ")}
                </div>

                <div className="publicTripMeta">
                  <div>
                    <span>VEHICLE</span>
                    <strong>{trip.vehicle}</strong>
                  </div>
                  <div>
                    <span>AVAILABLE CAPACITY</span>
                    <strong>{trip.capacity}</strong>
                  </div>
                  <div>
                    <span>DEPARTURE</span>
                    <strong>{trip.departure}</strong>
                  </div>
                </div>

                <div className="publicTripCardBottom">
                  <strong>{trip.price}</strong>
                  <button
                    type="button"
                    onClick={() => setSelectedTrip(trip)}
                  >
                    View trip <span aria-hidden="true">↗</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="publicTripEmpty">
            No sample trips match those locations. Try another search.
          </p>
        )}
      </div>

      {selectedTrip && (
        <div className="publicTripDetail" role="dialog" aria-modal="true">
          <div className="publicTripDetailPanel">
            <button
              className="publicTripClose"
              type="button"
              onClick={() => setSelectedTrip(null)}
              aria-label="Close trip details"
            >
              ×
            </button>

            <p className="eyebrow">SAMPLE TRIP DETAILS</p>
            <h3>
              {selectedTrip.origin} → {selectedTrip.destination}
            </h3>
            <p>
              This demonstration shows how a cargo owner could review a
              transporter's route and available cargo capacity.
            </p>

            <div className="publicTripDetailInfo">
              <span>Vehicle</span>
              <strong>{selectedTrip.vehicle}</strong>
              <span>Available capacity</span>
              <strong>{selectedTrip.capacity}</strong>
              <span>Route stops</span>
              <strong>{selectedTrip.stops.join(" → ")}</strong>
              <span>Price</span>
              <strong>{selectedTrip.price}</strong>
            </div>

            <p className="publicTripNotice">
              This is a sample trip. Booking and quotation requests are not
              connected in this demonstration.
            </p>

            <button
              className="button buttonDark"
              type="button"
              onClick={() => setSelectedTrip(null)}
            >
              Close details
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
