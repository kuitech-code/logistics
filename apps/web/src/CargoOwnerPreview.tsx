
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
    capacityKg: 2500,
    vehicle: "Covered lorry",
  },
  {
    id: "eldoret-nairobi",
    stops: ["Eldoret", "Nakuru", "Nairobi"],
    capacityKg: 1800,
    vehicle: "Medium truck",
  },
  {
    id: "nairobi-mombasa",
    stops: ["Nairobi", "Voi", "Mombasa"],
    capacityKg: 3200,
    vehicle: "Curtain-side truck",
  },
];

export function CargoOwnerPreview() {
  const [origin, setOrigin] = useState("Nyahururu");
  const [destination, setDestination] = useState("Nairobi");
  const [weightKg, setWeightKg] = useState("");

  const [search, setSearch] = useState({
    origin: "Nyahururu",
    destination: "Nairobi",
    weightKg: null as number | null,
  });

  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [requestSubmitted, setRequestSubmitted] = useState(false);

  const matchingTrips = routeOptions.filter((trip) => {
    const originIndex = trip.stops.indexOf(search.origin);
    const destinationIndex = trip.stops.indexOf(search.destination);

    const routeMatches =
      originIndex >= 0 && destinationIndex > originIndex;

    const weightMatches =
      search.weightKg === null ||
      trip.capacityKg >= search.weightKg;

    return routeMatches && weightMatches;
  });

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSearch({
      origin,
      destination,
      weightKg: weightKg.trim() ? Number(weightKg) : null,
    });

    setSelectedTripId(null);
  }

  function handleCargoRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequestSubmitted(true);
  }

  return (
    <div className="cargoPreviewPanel">
      <div className="cargoPreviewHeader">
        <div>
          <p className="cargoPreviewKicker">ROUTE SEARCH</p>
          <h3>Find space along a route</h3>
        </div>
        <span className="cargoDemoBadge">DEMO MARKETPLACE</span>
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
          <span>Estimated weight (optional)</span>
          <span className="cargoWeightInput">
            <input
              type="number"
              min="1"
              max="100000"
              step="1"
              placeholder="Not sure?"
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
        <span>
          {search.weightKg === null
            ? "Showing routes without a weight restriction"
            : "Comparing available capacity"}
        </span>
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
                <span>Available capacity</span>
                <strong>{trip.capacityKg.toLocaleString()} kg</strong>
                <button
                  className="cargoRequestButton"
                  type="button"
                  aria-pressed={selectedTripId === trip.id}
                  onClick={() => {
                    setSelectedTripId(trip.id);
                    setRequestSubmitted(false);
                  }}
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
          No routes match that search. Try another route or a lower estimated
          weight.
        </p>
      )}

      {selectedTripId && (
        <form className="sampleWorkflowForm" onSubmit={handleCargoRequest}>
          <div>
            <p className="cargoPreviewKicker">CARGO DETAILS</p>
            <h4>Tell the transporter what you need moved</h4>
            <p className="driverHelpText">
              You don't need to know the exact weight. Describe your goods and
              add a photograph if you have one.
            </p>
          </div>

          <label>
            What are you transporting?
            <input
              required
              placeholder="e.g. Potatoes, furniture, cement"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          <label>
            How many items, bags, boxes or pallets?
            <input
              placeholder="e.g. 30 bags or 5 boxes"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>

          <label>
            Upload a photograph (optional)
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                setPhotoName(event.target.files?.[0]?.name ?? "");
                setRequestSubmitted(false);
              }}
            />
          </label>

          {photoName && (
            <p className="ownerInlineSuccess">
              Photograph selected: {photoName}
            </p>
          )}

          <p className="driverHelpText">
            Weight can be confirmed by the transporter before the booking is
            finalised. A photograph helps describe the load but cannot confirm
            its actual weight.
          </p>

          <button className="button buttonDark" type="submit">
            Request a transport quote →
          </button>

          {requestSubmitted && (
            <p className="ownerInlineSuccess" role="status">
              Demonstration request prepared for{" "}
              {routeOptions
                .find((trip) => trip.id === selectedTripId)
                ?.stops.join(" → ")}
              . This has not been sent to a transporter.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
