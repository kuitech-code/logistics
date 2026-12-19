import { useState, type FormEvent } from "react";

type SampleTrip = {
  id: string;
  stops: string[];
  capacityKg: number;
  vehicle: string;
};

const locations = [
  "Eldoret",
  "Mombasa",
  "Nairobi",
  "Nakuru",
  "Nyahururu",
  "Voi",
];

const sampleTrips: SampleTrip[] = [
  {
    id: "nyahururu-nairobi",
    stops: ["Nyahururu", "Nakuru", "Nairobi"],
    capacityKg: 2_500,
    vehicle: "Covered lorry",
  },
  {
    id: "eldoret-nairobi",
    stops: ["Eldoret", "Nakuru", "Nairobi"],
    capacityKg: 1_800,
    vehicle: "Medium truck",
  },
  {
    id: "nairobi-mombasa",
    stops: ["Nairobi", "Voi", "Mombasa"],
    capacityKg: 3_200,
    vehicle: "Curtain-side truck",
  },
];

export function CargoOwnerPreview() {
  const [origin, setOrigin] = useState("Nyahururu");
  const [destination, setDestination] = useState("Nairobi");
  const [weightKg, setWeightKg] = useState("500");
  const [search, setSearch] = useState({
    origin: "Nyahururu",
    destination: "Nairobi",
    weightKg: 500,
  });
  const [requestedTripId, setRequestedTripId] = useState<string | null>(null);

  const matchingTrips = sampleTrips.filter((trip) => {
    const originIndex = trip.stops.indexOf(search.origin);
    const destinationIndex = trip.stops.indexOf(search.destination);
    return (
      originIndex >= 0 &&
      destinationIndex > originIndex &&
      trip.capacityKg >= search.weightKg
    );
  });

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch({ origin, destination, weightKg: Number(weightKg) });
    setRequestedTripId(null);
  }

  return (
    <div className="cargoPreviewPanel">
      <div className="cargoPreviewHeader">
        <div>
          <p className="cargoPreviewKicker">TRY A SAMPLE SEARCH</p>
          <h3>Find space along a route</h3>
        </div>
        <span className="cargoDemoBadge">DEMO DATA</span>
      </div>

      <form className="cargoSearchForm" onSubmit={handleSearch}>
        <label>
          <span>Pickup</span>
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
          <span>Delivery</span>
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
        <label>
          <span>Cargo weight</span>
          <span className="cargoWeightInput">
            <input
              type="number"
              min="1"
              max="100000"
              step="1"
              required
              value={weightKg}
              onChange={(event) => setWeightKg(event.target.value)}
            />
            <span>kg</span>
          </span>
        </label>
        <button className="button buttonDark cargoSearchButton" type="submit">
          Search sample trips <span aria-hidden="true">→</span>
        </button>
      </form>

      <div className="cargoResultsHeader" aria-live="polite">
        <h4>{matchingTrips.length} sample routes</h4>
        <span>Illustrative only · not live availability</span>
      </div>

      {matchingTrips.length > 0 ? (
        <div className="cargoResults">
          {matchingTrips.map((trip) => (
            <article className="cargoTripCard" key={trip.id}>
              <div className="cargoTripDetails">
                <p className="cargoTripVehicle">{trip.vehicle} · sample trip</p>
                <div className="cargoTripStops" aria-label="Trip stops">
                  {trip.stops.map((stop, index) => (
                    <span className="cargoTripStop" key={stop}>
                      {index > 0 && (
                        <span
                          className="cargoTripConnector"
                          aria-hidden="true"
                        />
                      )}
                      <span className="cargoTripDot" aria-hidden="true" />
                      <span>{stop}</span>
                    </span>
                  ))}
                </div>
              </div>
              <div className="cargoTripAction">
                <span>Sample space</span>
                <strong>{trip.capacityKg.toLocaleString()} kg</strong>
                <button
                  className="cargoRequestButton"
                  type="button"
                  onClick={() => setRequestedTripId(trip.id)}
                >
                  Try booking <span aria-hidden="true">↗</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="cargoEmptyState">
          No sample routes match that search. Try another route or a lower cargo
          weight.
        </p>
      )}

      {requestedTripId && (
        <p className="cargoDemoNotice" role="status">
          Preview only: no booking was sent. Live booking will be available when
          this page is connected to the marketplace API.
        </p>
      )}
    </div>
  );
}
