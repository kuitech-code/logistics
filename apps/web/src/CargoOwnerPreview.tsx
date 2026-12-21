import { useState, type FormEvent } from "react";

type RouteOption = {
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

const routeOptions: RouteOption[] = [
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
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  const matchingTrips = routeOptions.filter((trip) => {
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
    setSelectedTripId(null);
  }

  return (
    <div className="cargoPreviewPanel">
      <div className="cargoPreviewHeader">
        <div>
          <p className="cargoPreviewKicker">ROUTE SEARCH</p>
          <h3>Find space along a route</h3>
        </div>
        <span className="cargoDemoBadge">ROUTE OPTIONS</span>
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
          Search routes <span aria-hidden="true">→</span>
        </button>
      </form>

      <div className="cargoResultsHeader" aria-live="polite">
        <h4>
          {matchingTrips.length}{" "}
          {matchingTrips.length === 1 ? "route" : "routes"} found
        </h4>
        <span>Compare route stops and offered capacity</span>
      </div>

      {matchingTrips.length > 0 ? (
        <div className="cargoResults">
          {matchingTrips.map((trip) => (
            <article className="cargoTripCard" key={trip.id}>
              <div className="cargoTripDetails">
                <p className="cargoTripVehicle">{trip.vehicle}</p>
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
                <span>Space offered</span>
                <strong>{trip.capacityKg.toLocaleString()} kg</strong>
                <button
                  className="cargoRequestButton"
                  type="button"
                  aria-pressed={selectedTripId === trip.id}
                  onClick={() => setSelectedTripId(trip.id)}
                >
                  {selectedTripId === trip.id
                    ? "Route selected"
                    : "Select route"}{" "}
                  <span aria-hidden="true">↗</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="cargoEmptyState">
          No routes match that search. Try another route or a lower cargo
          weight.
        </p>
      )}

      {selectedTripId && (
        <p className="cargoDemoNotice" role="status">
          Route selected:{" "}
          {routeOptions
            .find((trip) => trip.id === selectedTripId)
            ?.stops.join(" → ")}
          . Choose another route from the results to compare options.
        </p>
      )}
    </div>
  );
}
