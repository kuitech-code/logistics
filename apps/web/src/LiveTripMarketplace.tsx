import { useState, type FormEvent } from "react";
import { apiRequest, getApiErrorMessage } from "./api";

type TripStop = {
  id: string;
  name: string;
  stopOrder: number;
};

type Trip = {
  id: string;
  origin: string;
  destination: string;
  departure_at: string;
  estimated_arrival_at: string | null;
  available_capacity_kg: number;
  registration_number: string;
  vehicle_type: string;
  transporter_name: string;
  stops: TripStop[];
};

type TripSearchFilters = {
  origin: string;
  destination: string;
  departureFrom: string;
  departureTo: string;
  minCapacityKg: string;
};

type AuthSession = {
  accessToken: string;
  user: {
    fullName: string;
    email: string;
  };
};

type Booking = {
  id: string;
  status: string;
  capacityReservation: {
    expires_at: string;
  };
};

type CustomerBooking = {
  id: string;
  status: string;
  trip_status: string;
  origin_text: string;
  destination_text: string;
  departure_at: string;
  pickup_stop: string;
  delivery_stop: string;
  cargo_category_code: string;
  cargo_description: string;
  weight_kg: number;
  reservation_status: string | null;
  reservation_expires_at: string | null;
  collected_at: string | null;
  delivered_at: string | null;
  completed_at: string | null;
  quote_id: string | null;
  quote_amount_minor: number | string | null;
  quote_currency: string | null;
  quote_status: string | null;
};

const cargoCategories = [
  ["FURNITURE", "Furniture"],
  ["HOUSEHOLD_GOODS", "Household goods"],
  ["AGRICULTURAL_PRODUCE", "Agricultural produce"],
  ["CONSTRUCTION_MATERIALS", "Construction materials"],
  ["COMMERCIAL_MERCHANDISE", "Commercial merchandise"],
  ["MACHINERY", "Machinery"],
  ["PARCELS", "Parcels"],
  ["OTHER", "Other"],
];

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(value));
}

function dateBoundaryAsIso(value: string, endOfDay: boolean): string {
  const boundary = endOfDay ? "23:59:59.999" : "00:00:00";
  return new Date(`${value}T${boundary}+03:00`).toISOString();
}

export function LiveTripMarketplace() {
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departureFrom, setDepartureFrom] = useState("");
  const [departureTo, setDepartureTo] = useState("");
  const [minCapacityKg, setMinCapacityKg] = useState("");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [totalTripCount, setTotalTripCount] = useState(0);
  const [nextTripPage, setNextTripPage] = useState(1);
  const [activeSearch, setActiveSearch] = useState<TripSearchFilters | null>(
    null,
  );
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingMoreTrips, setLoadingMoreTrips] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);

  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [signedInName, setSignedInName] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [pickupStopId, setPickupStopId] = useState("");
  const [deliveryStopId, setDeliveryStopId] = useState("");
  const [category, setCategory] = useState("HOUSEHOLD_GOODS");
  const [description, setDescription] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [pickupInstructions, setPickupInstructions] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingConfirmation, setBookingConfirmation] = useState("");
  const [customerBookings, setCustomerBookings] = useState<CustomerBooking[]>(
    [],
  );
  const [loadingCustomerBookings, setLoadingCustomerBookings] = useState(false);
  const [customerBookingsError, setCustomerBookingsError] = useState("");
  const [confirmingBookingId, setConfirmingBookingId] = useState<string | null>(
    null,
  );
  const [acceptingQuoteBookingId, setAcceptingQuoteBookingId] = useState<
    string | null
  >(null);
  const [confirmCancelBookingId, setConfirmCancelBookingId] = useState<
    string | null
  >(null);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(
    null,
  );

  async function loadCustomerBookings(token: string) {
    setLoadingCustomerBookings(true);
    setCustomerBookingsError("");
    try {
      const result = await apiRequest<CustomerBooking[]>("/api/v1/bookings", {
        accessToken: token,
      });
      setCustomerBookings(result);
    } catch (error) {
      setCustomerBookingsError(getApiErrorMessage(error));
    } finally {
      setLoadingCustomerBookings(false);
    }
  }

  async function searchTrips(
    filters: TripSearchFilters,
    page: number,
    append: boolean,
  ) {
    if (append) setLoadingMoreTrips(true);
    else setSearching(true);
    setSearchError("");
    const params = new URLSearchParams();
    if (filters.origin) params.set("origin", filters.origin);
    if (filters.destination) params.set("destination", filters.destination);
    if (filters.departureFrom) {
      params.set(
        "departureFrom",
        dateBoundaryAsIso(filters.departureFrom, false),
      );
    }
    if (filters.departureTo) {
      params.set("departureTo", dateBoundaryAsIso(filters.departureTo, true));
    }
    if (filters.minCapacityKg) {
      params.set("minCapacityKg", filters.minCapacityKg);
    }
    params.set("page", String(page));
    params.set("pageSize", "20");

    try {
      const result = await apiRequest<Trip[]>(
        `/api/v1/trips?${params.toString()}`,
        { includePagination: true },
      );
      setTrips((current) =>
        append
          ? [
              ...current,
              ...result.data.filter(
                (trip) => !current.some((existing) => existing.id === trip.id),
              ),
            ]
          : result.data,
      );
      setTotalTripCount(result.pagination.total);
      setNextTripPage(result.pagination.page + 1);
    } catch (error) {
      if (!append) {
        setTrips([]);
        setTotalTripCount(0);
      }
      setSearchError(`${getApiErrorMessage(error)} Please try again.`);
    } finally {
      if (append) setLoadingMoreTrips(false);
      else setSearching(false);
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filters = {
      origin: origin.trim(),
      destination: destination.trim(),
      departureFrom,
      departureTo,
      minCapacityKg,
    };
    setActiveSearch(filters);
    setSelectedTrip(null);
    setBookingConfirmation("");
    setHasSearched(true);
    await searchTrips(filters, 1, false);
  }

  function chooseTrip(trip: Trip) {
    setSelectedTrip(trip);
    setPickupStopId(trip.stops[0]?.id ?? "");
    setDeliveryStopId(trip.stops[1]?.id ?? "");
    setBookingError("");
    setBookingConfirmation("");
  }

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    const body =
      authMode === "register"
        ? {
            fullName: fullName.trim(),
            email: email.trim(),
            password,
            ...(phone.trim() ? { phone: phone.trim() } : {}),
          }
        : { email: email.trim(), password };

    try {
      const session = await apiRequest<AuthSession>(
        `/api/v1/auth/${authMode}`,
        { method: "POST", body },
      );
      setAccessToken(session.accessToken);
      setSignedInName(session.user.fullName);
      setPassword("");
      await loadCustomerBookings(session.accessToken);
    } catch (error) {
      setAuthError(getApiErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTrip) return;
    setBookingLoading(true);
    setBookingError("");

    try {
      const booking = await apiRequest<Booking>(
        `/api/v1/trips/${selectedTrip.id}/bookings`,
        {
          method: "POST",
          accessToken,
          body: {
            pickupStopId,
            deliveryStopId,
            cargoCategoryCode: category,
            description: description.trim(),
            weightKg: Number(weightKg),
            ...(pickupInstructions.trim()
              ? { pickupInstructions: pickupInstructions.trim() }
              : {}),
            ...(deliveryInstructions.trim()
              ? { deliveryInstructions: deliveryInstructions.trim() }
              : {}),
          },
        },
      );
      setBookingConfirmation(
        `Request ${booking.id} created. Its capacity hold expires ${formatDate(booking.capacityReservation.expires_at)}.`,
      );
      setSelectedTrip(null);
      await loadCustomerBookings(accessToken);
    } catch (error) {
      setBookingError(getApiErrorMessage(error));
    } finally {
      setBookingLoading(false);
    }
  }

  async function confirmDelivery(bookingId: string) {
    setConfirmingBookingId(bookingId);
    setCustomerBookingsError("");
    try {
      await apiRequest(`/api/v1/bookings/${bookingId}/confirm-delivery`, {
        method: "POST",
        accessToken,
      });
      setCustomerBookings((current) =>
        current.map((booking) =>
          booking.id === bookingId
            ? { ...booking, status: "COMPLETED" }
            : booking,
        ),
      );
    } catch (error) {
      setCustomerBookingsError(getApiErrorMessage(error));
    } finally {
      setConfirmingBookingId(null);
    }
  }

  async function acceptQuote(booking: CustomerBooking) {
    if (!booking.quote_id) return;
    setAcceptingQuoteBookingId(booking.id);
    setCustomerBookingsError("");
    try {
      await apiRequest(`/api/v1/bookings/${booking.id}/accept-quote`, {
        method: "POST",
        accessToken,
        body: { quoteId: booking.quote_id },
      });
      setCustomerBookings((current) =>
        current.map((item) =>
          item.id === booking.id
            ? { ...item, status: "CONFIRMED", quote_status: "ACCEPTED" }
            : item,
        ),
      );
      await loadCustomerBookings(accessToken);
    } catch (error) {
      setCustomerBookingsError(getApiErrorMessage(error));
    } finally {
      setAcceptingQuoteBookingId(null);
    }
  }

  async function cancelBooking(bookingId: string) {
    setCancellingBookingId(bookingId);
    setCustomerBookingsError("");
    try {
      await apiRequest(`/api/v1/bookings/${bookingId}`, {
        method: "DELETE",
        accessToken,
      });
      setCustomerBookings((current) =>
        current.map((booking) =>
          booking.id === bookingId
            ? {
                ...booking,
                status: "CANCELLED",
                reservation_status: "CANCELLED",
              }
            : booking,
        ),
      );
      setConfirmCancelBookingId(null);
      await loadCustomerBookings(accessToken);
    } catch (error) {
      setCustomerBookingsError(getApiErrorMessage(error));
    } finally {
      setCancellingBookingId(null);
    }
  }

  const pickupIndex = selectedTrip?.stops.findIndex(
    (stop) => stop.id === pickupStopId,
  );
  const deliveryStops =
    selectedTrip && pickupIndex !== undefined && pickupIndex >= 0
      ? selectedTrip.stops.slice(pickupIndex + 1)
      : [];

  return (
    <div className="liveMarketplace">
      <div className="liveMarketplaceHeader">
        <div>
          <p className="cargoPreviewKicker">FIND YOUR NEXT SHIPMENT</p>
          <h3>Search real trips</h3>
        </div>
        <span className="liveApiBadge">ROUTE SEARCH</span>
      </div>

      <form className="liveSearchForm" onSubmit={handleSearch}>
        <label>
          <span>From</span>
          <input
            value={origin}
            onChange={(event) => setOrigin(event.target.value)}
            placeholder="e.g. Nakuru"
          />
        </label>
        <label>
          <span>To</span>
          <input
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            placeholder="e.g. Nairobi"
          />
        </label>
        <label>
          <span>Departing from</span>
          <input
            type="date"
            max={departureTo || undefined}
            value={departureFrom}
            onChange={(event) => setDepartureFrom(event.target.value)}
          />
        </label>
        <label>
          <span>Departing by</span>
          <input
            type="date"
            min={departureFrom || undefined}
            value={departureTo}
            onChange={(event) => setDepartureTo(event.target.value)}
          />
        </label>
        <label>
          <span>Minimum offered capacity (kg)</span>
          <input
            type="number"
            min="1"
            max="100000"
            step="1"
            value={minCapacityKg}
            onChange={(event) => setMinCapacityKg(event.target.value)}
          />
        </label>
        <button
          className="button buttonDark cargoSearchButton"
          type="submit"
          disabled={searching}
        >
          {searching ? "Searching..." : "Search live trips"}
          <span aria-hidden="true">→</span>
        </button>
      </form>

      {searchError && (
        <p className="liveError" role="alert">
          {searchError}
        </p>
      )}

      {hasSearched && !searching && !searchError && trips.length === 0 && (
        <p className="cargoEmptyState">
          No live trips match that route. Try different locations or check back
          later.
        </p>
      )}

      {trips.length > 0 && (
        <div className="liveTripResults" aria-live="polite">
          <p className="liveResultCount">
            {trips.length < totalTripCount
              ? `Showing ${trips.length} of ${totalTripCount} live trips`
              : `${totalTripCount} live ${totalTripCount === 1 ? "trip" : "trips"} found`}
          </p>
          {trips.map((trip) => (
            <article className="liveTripCard" key={trip.id}>
              <div className="liveTripMain">
                <p className="cargoTripVehicle">
                  {trip.transporter_name} · {trip.vehicle_type} ·{" "}
                  {trip.registration_number}
                </p>
                <div className="cargoTripStops" aria-label="Trip stops">
                  {trip.stops.map((stop, index) => (
                    <span className="cargoTripStop" key={stop.id}>
                      {index > 0 && (
                        <span
                          className="cargoTripConnector"
                          aria-hidden="true"
                        />
                      )}
                      <span className="cargoTripDot" aria-hidden="true" />
                      <span>{stop.name}</span>
                    </span>
                  ))}
                </div>
                <p className="liveTripDate">
                  Departs {formatDate(trip.departure_at)}
                </p>
              </div>
              <div className="liveTripAction">
                <span>Capacity offered</span>
                <strong>
                  {Number(trip.available_capacity_kg).toLocaleString()} kg
                </strong>
                <button
                  className="cargoRequestButton"
                  type="button"
                  onClick={() => chooseTrip(trip)}
                >
                  Request space <span aria-hidden="true">↗</span>
                </button>
              </div>
            </article>
          ))}
          {trips.length < totalTripCount && activeSearch && (
            <button
              className="driverRefresh"
              type="button"
              disabled={loadingMoreTrips}
              onClick={() => void searchTrips(activeSearch, nextTripPage, true)}
            >
              {loadingMoreTrips ? "Loading more trips..." : "Show more trips"}
            </button>
          )}
        </div>
      )}

      {selectedTrip && (
        <div className="liveBookingPanel">
          <div className="liveBookingHeading">
            <div>
              <p className="cargoPreviewKicker">BOOKING REQUEST</p>
              <h4>
                {selectedTrip.origin} to {selectedTrip.destination}
              </h4>
            </div>
            <button
              className="liveCloseButton"
              type="button"
              onClick={() => setSelectedTrip(null)}
              aria-label="Close booking form"
            >
              Close
            </button>
          </div>

          {!accessToken ? (
            <form className="liveFormGrid" onSubmit={handleAuth}>
              <div className="liveAuthToggle" aria-label="Account options">
                <button
                  type="button"
                  className={authMode === "register" ? "selected" : ""}
                  onClick={() => {
                    setAuthMode("register");
                    setAuthError("");
                  }}
                >
                  Create account
                </button>
                <button
                  type="button"
                  className={authMode === "login" ? "selected" : ""}
                  onClick={() => {
                    setAuthMode("login");
                    setAuthError("");
                  }}
                >
                  Sign in
                </button>
              </div>
              {authMode === "register" && (
                <label>
                  <span>Full name</span>
                  <input
                    autoComplete="name"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                  />
                </label>
              )}
              <label>
                <span>Email</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              {authMode === "register" && (
                <label>
                  <span>Kenyan phone number (optional)</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    placeholder="0712345678"
                    pattern="(\+254|0)[0-9]{9}"
                    title="Enter a Kenyan number like 0712345678 or +254712345678."
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </label>
              )}
              <label>
                <span>Password</span>
                <input
                  type="password"
                  autoComplete={
                    authMode === "register"
                      ? "new-password"
                      : "current-password"
                  }
                  required
                  minLength={authMode === "register" ? 12 : 1}
                  pattern={
                    authMode === "register"
                      ? "(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{12,}"
                      : undefined
                  }
                  title="Use at least 12 characters with uppercase, lowercase, and a number."
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                {authMode === "register" && (
                  <small>
                    At least 12 characters with uppercase, lowercase, and a
                    number.
                  </small>
                )}
              </label>
              {authError && (
                <p className="liveError" role="alert">
                  {authError}
                </p>
              )}
              <button
                className="button buttonDark liveSubmitButton"
                type="submit"
                disabled={authLoading}
              >
                {authLoading
                  ? "Please wait..."
                  : authMode === "register"
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>
          ) : (
            <form className="liveFormGrid" onSubmit={handleBooking}>
              <p className="liveSignedIn">Signed in as {signedInName}</p>
              <label>
                <span>Pickup stop</span>
                <select
                  required
                  value={pickupStopId}
                  onChange={(event) => {
                    setPickupStopId(event.target.value);
                    const pickupPosition = selectedTrip.stops.findIndex(
                      (stop) => stop.id === event.target.value,
                    );
                    setDeliveryStopId(
                      selectedTrip.stops[pickupPosition + 1]?.id ?? "",
                    );
                  }}
                >
                  {selectedTrip.stops.slice(0, -1).map((stop) => (
                    <option key={stop.id} value={stop.id}>
                      {stop.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Delivery stop</span>
                <select
                  required
                  value={deliveryStopId}
                  onChange={(event) => setDeliveryStopId(event.target.value)}
                >
                  {deliveryStops.map((stop) => (
                    <option key={stop.id} value={stop.id}>
                      {stop.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Cargo category</span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  {cargoCategories.map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Weight (kg)</span>
                <input
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  required
                  value={weightKg}
                  onChange={(event) => setWeightKg(event.target.value)}
                />
              </label>
              <label className="liveFieldWide">
                <span>Describe your cargo</span>
                <input
                  required
                  minLength={2}
                  maxLength={500}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="e.g. 8 boxes of kitchen supplies"
                />
              </label>
              <label>
                <span>Pickup instructions (optional)</span>
                <input
                  maxLength={1000}
                  value={pickupInstructions}
                  onChange={(event) =>
                    setPickupInstructions(event.target.value)
                  }
                />
              </label>
              <label>
                <span>Delivery instructions (optional)</span>
                <input
                  maxLength={1000}
                  value={deliveryInstructions}
                  onChange={(event) =>
                    setDeliveryInstructions(event.target.value)
                  }
                />
              </label>
              {bookingError && (
                <p className="liveError" role="alert">
                  {bookingError}
                </p>
              )}
              <button
                className="button buttonDark liveSubmitButton"
                type="submit"
                disabled={bookingLoading}
              >
                {bookingLoading ? "Sending request..." : "Send booking request"}
              </button>
              <p className="liveFormNote">
                This sends a real request to the trip's assigned driver. The
                driver must accept it before your booking is confirmed.
              </p>
            </form>
          )}
        </div>
      )}

      {bookingConfirmation && (
        <p className="liveSuccess" role="status">
          {bookingConfirmation}
        </p>
      )}

      {accessToken && (
        <section
          className="customerBookingDashboard"
          aria-labelledby="customer-bookings-title"
        >
          <div className="customerBookingHeader">
            <div>
              <p className="cargoPreviewKicker">CUSTOMER ACCOUNT</p>
              <h3 id="customer-bookings-title">Your cargo requests</h3>
            </div>
            <div className="customerBookingHeaderActions">
              <button
                className="driverRefresh"
                type="button"
                onClick={() => void loadCustomerBookings(accessToken)}
                disabled={loadingCustomerBookings}
              >
                {loadingCustomerBookings ? "Refreshing..." : "Refresh"}
              </button>
              <button
                className="liveSignOut"
                type="button"
                onClick={() => {
                  setAccessToken("");
                  setSignedInName("");
                  setCustomerBookings([]);
                  setCustomerBookingsError("");
                  setConfirmCancelBookingId(null);
                  setCancellingBookingId(null);
                }}
              >
                Sign out
              </button>
            </div>
          </div>
          {customerBookingsError && (
            <p className="liveError" role="alert">
              {customerBookingsError}
            </p>
          )}
          {loadingCustomerBookings && customerBookings.length === 0 ? (
            <p className="cargoEmptyState">Loading your requests...</p>
          ) : customerBookings.length === 0 ? (
            <p className="cargoEmptyState">
              You haven’t sent any cargo requests yet.
            </p>
          ) : (
            <div className="driverBookingList">
              {customerBookings.map((booking) => (
                <article className="driverBookingCard" key={booking.id}>
                  <div className="driverBookingTopline">
                    <span className="driverBookingStatus">
                      {booking.status.replaceAll("_", " ")}
                    </span>
                    <span>
                      Trip: {booking.trip_status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <h4>
                    {booking.origin_text} to {booking.destination_text}
                  </h4>
                  <p className="driverBookingRoute">
                    {booking.pickup_stop} → {booking.delivery_stop}
                  </p>
                  <p className="driverBookingCargo">
                    {booking.cargo_description} ·{" "}
                    {Number(booking.weight_kg).toLocaleString()} kg ·{" "}
                    {booking.cargo_category_code.replaceAll("_", " ")}
                  </p>
                  <p className="driverBookingDate">
                    Departs {formatDate(booking.departure_at)}
                  </p>
                  {booking.collected_at && (
                    <p className="driverBookingDate">
                      Collected {formatDate(booking.collected_at)}
                    </p>
                  )}
                  {booking.delivered_at && (
                    <p className="driverBookingDate">
                      Delivered {formatDate(booking.delivered_at)}
                    </p>
                  )}
                  {booking.reservation_expires_at &&
                    ["PENDING", "QUOTED"].includes(booking.status) && (
                      <p className="driverBookingExpiry">
                        Capacity hold expires{" "}
                        {formatDate(booking.reservation_expires_at)}
                      </p>
                    )}
                  {booking.quote_status === "PENDING" &&
                    booking.quote_amount_minor !== null && (
                      <p className="driverBookingCargo">
                        Quote: KSH{" "}
                        {(
                          Number(booking.quote_amount_minor) / 100
                        ).toLocaleString("en-KE", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </p>
                    )}
                  {booking.status === "QUOTED" &&
                    booking.quote_status === "PENDING" &&
                    booking.quote_id && (
                      <div className="driverBookingActions">
                        <button
                          className="driverAcceptButton"
                          type="button"
                          disabled={
                            confirmingBookingId !== null ||
                            acceptingQuoteBookingId !== null
                          }
                          onClick={() => void acceptQuote(booking)}
                        >
                          {acceptingQuoteBookingId === booking.id
                            ? "Accepting..."
                            : "Accept quote"}
                        </button>
                      </div>
                    )}
                  {["PENDING", "QUOTED", "CONFIRMED"].includes(
                    booking.status,
                  ) && (
                    <div className="driverBookingActions">
                      {confirmCancelBookingId === booking.id ? (
                        <div className="customerCancelConfirmation">
                          <p>
                            Cancel this request and release its reserved
                            capacity?
                          </p>
                          <button
                            className="driverRejectButton"
                            type="button"
                            disabled={cancellingBookingId !== null}
                            onClick={() => void cancelBooking(booking.id)}
                          >
                            {cancellingBookingId === booking.id
                              ? "Cancelling..."
                              : "Yes, cancel request"}
                          </button>
                          <button
                            className="driverRefresh"
                            type="button"
                            disabled={cancellingBookingId !== null}
                            onClick={() => setConfirmCancelBookingId(null)}
                          >
                            Keep request
                          </button>
                        </div>
                      ) : (
                        <button
                          className="driverRejectButton"
                          type="button"
                          disabled={
                            confirmingBookingId !== null ||
                            acceptingQuoteBookingId !== null ||
                            cancellingBookingId !== null
                          }
                          onClick={() => setConfirmCancelBookingId(booking.id)}
                        >
                          Cancel request
                        </button>
                      )}
                    </div>
                  )}
                  {booking.status === "DELIVERED" && (
                    <div className="driverBookingActions">
                      <button
                        className="driverAcceptButton"
                        type="button"
                        disabled={
                          confirmingBookingId !== null ||
                          acceptingQuoteBookingId !== null ||
                          cancellingBookingId !== null
                        }
                        onClick={() => void confirmDelivery(booking.id)}
                      >
                        {confirmingBookingId === booking.id
                          ? "Confirming..."
                          : "Confirm delivery"}
                      </button>
                    </div>
                  )}
                  {booking.status === "COMPLETED" && (
                    <p className="ownerInlineSuccess" role="status">
                      Delivery confirmed
                    </p>
                  )}
                  {booking.status === "CANCELLED" && (
                    <p className="driverBookingDate">
                      Request cancelled and capacity released
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <p className="liveMarketplaceNote">
        Compare routes, send cargo requests, and follow each shipment through
        delivery.
      </p>
    </div>
  );
}
