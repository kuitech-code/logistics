import { useState, type FormEvent } from "react";

import { apiRequest, getApiErrorMessage } from "./api";

type AuthSession = {
  accessToken: string;
  user: {
    id: string;
    fullName: string;
    email: string;
  };
};

type Organization = {
  id: string;
  name: string;
  membership_status: string;
  roles: string[];
};

type Vehicle = {
  id: string;
  registration_number: string;
  vehicle_type: string;
  max_load_kg: number;
  active: boolean;
};

type Driver = {
  id: string;
  user_id: string;
  full_name: string;
  licence_number: string;
  licence_class: string | null;
  licence_expires_at: string | null;
  verification_status: string;
  assigned_vehicle_ids: string[];
};

type CreatedTrip = {
  id: string;
};

type OrganizationTrip = {
  id: string;
  status: string;
  origin_text: string;
  destination_text: string;
  departure_at: string;
  estimated_arrival_at: string | null;
  available_capacity_kg: number;
};

type OrganizationBooking = {
  id: string;
  trip_id: string;
  status: string;
  customer_name: string;
  origin_text: string;
  destination_text: string;
  departure_at: string;
  pickup_stop: string;
  delivery_stop: string;
  cargo_category_code: string;
  cargo_description: string;
  weight_kg: number;
  reservation_expires_at: string | null;
  quote_id: string | null;
  quote_amount_minor: number | string | null;
  quote_currency: string | null;
  quote_status: string | null;
  quote_valid_until: string | null;
};

function localDateTime(hoursFromNow: number): string {
  const date = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function formatOwnerDate(value: string): string {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(value));
}

export function OwnerTripDashboard() {
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [ownerUserId, setOwnerUserId] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [organizationError, setOrganizationError] = useState("");
  const [workspaceError, setWorkspaceError] = useState("");
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [vehicleRegistration, setVehicleRegistration] = useState("");
  const [vehicleType, setVehicleType] = useState("LORRY");
  const [vehicleCapacity, setVehicleCapacity] = useState("10000");
  const [vehicleError, setVehicleError] = useState("");
  const [driverLicenceNumber, setDriverLicenceNumber] = useState("");
  const [driverLicenceClass, setDriverLicenceClass] = useState("C");
  const [driverLicenceExpiry, setDriverLicenceExpiry] = useState("");
  const [driverError, setDriverError] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState("");
  const [savingSetup, setSavingSetup] = useState(false);

  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departureAt, setDepartureAt] = useState(() => localDateTime(24));
  const [arrivalAt, setArrivalAt] = useState(() => localDateTime(32));
  const [tripCapacity, setTripCapacity] = useState("5000");
  const [tripError, setTripError] = useState("");
  const [tripSuccess, setTripSuccess] = useState("");
  const [savingTrip, setSavingTrip] = useState(false);
  const [draftTripId, setDraftTripId] = useState("");
  const [organizationBookings, setOrganizationBookings] = useState<
    OrganizationBooking[]
  >([]);
  const [loadingOrganizationBookings, setLoadingOrganizationBookings] =
    useState(false);
  const [organizationBookingsError, setOrganizationBookingsError] =
    useState("");
  const [organizationBookingsSuccess, setOrganizationBookingsSuccess] =
    useState("");
  const [quoteAmounts, setQuoteAmounts] = useState<Record<string, string>>({});
  const [savingQuoteBookingId, setSavingQuoteBookingId] = useState<
    string | null
  >(null);
  const [organizationTrips, setOrganizationTrips] = useState<
    OrganizationTrip[]
  >([]);
  const [loadingOrganizationTrips, setLoadingOrganizationTrips] =
    useState(false);
  const [organizationTripsError, setOrganizationTripsError] = useState("");
  const [transitioningTripId, setTransitioningTripId] = useState<string | null>(
    null,
  );

  const activeOrganizations = organizations.filter(
    (organization) => organization.membership_status === "ACTIVE",
  );
  const selectedDriver = drivers.find((driver) => driver.id === driverId);
  const ownDriver = drivers.find((driver) => driver.user_id === ownerUserId);
  const activeVehicles = vehicles.filter((vehicle) => vehicle.active);
  const driverAlreadyAssigned =
    selectedDriver?.assigned_vehicle_ids.includes(vehicleId) ?? false;
  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId);

  async function loadOrganizationTrips(token: string, id: string) {
    setLoadingOrganizationTrips(true);
    setOrganizationTripsError("");
    try {
      const result = await apiRequest<OrganizationTrip[]>(
        `/api/v1/organizations/${id}/trips`,
        { accessToken: token },
      );
      setOrganizationTrips(result);
    } catch (error) {
      setOrganizationTripsError(getApiErrorMessage(error));
    } finally {
      setLoadingOrganizationTrips(false);
    }
  }

  async function loadOrganizationBookings(token: string, id: string) {
    setLoadingOrganizationBookings(true);
    setOrganizationBookingsError("");
    try {
      const result = await apiRequest<OrganizationBooking[]>(
        `/api/v1/organizations/${id}/bookings`,
        { accessToken: token },
      );
      setOrganizationBookings(result);
    } catch (error) {
      setOrganizationBookingsError(getApiErrorMessage(error));
    } finally {
      setLoadingOrganizationBookings(false);
    }
  }

  async function loadOrganizationData(token: string, id: string) {
    setLoadingWorkspace(true);
    setWorkspaceError("");
    void loadOrganizationBookings(token, id);
    void loadOrganizationTrips(token, id);
    try {
      const [vehicleResult, driverResult] = await Promise.all([
        apiRequest<Vehicle[]>(`/api/v1/organizations/${id}/vehicles`, {
          accessToken: token,
        }),
        apiRequest<Driver[]>(`/api/v1/organizations/${id}/drivers`, {
          accessToken: token,
        }),
      ]);
      setVehicles(vehicleResult);
      setDrivers(driverResult);
      const availableVehicles = vehicleResult.filter(
        (vehicle) => vehicle.active,
      );
      setVehicleId((current) =>
        availableVehicles.some((vehicle) => vehicle.id === current)
          ? current
          : (availableVehicles[0]?.id ?? ""),
      );
      setDriverId((current) =>
        driverResult.some((driver) => driver.id === current)
          ? current
          : (driverResult[0]?.id ?? ""),
      );
    } catch (error) {
      setWorkspaceError(getApiErrorMessage(error));
    } finally {
      setLoadingWorkspace(false);
    }
  }

  async function loadOrganizations(token: string) {
    setLoadingWorkspace(true);
    setWorkspaceError("");
    try {
      const result = await apiRequest<Organization[]>("/api/v1/organizations", {
        accessToken: token,
      });
      setOrganizations(result);
      const active = result.filter(
        (organization) => organization.membership_status === "ACTIVE",
      );
      if (active.length > 0) {
        const selected = active[0]!;
        setOrganizationId(selected.id);
        await loadOrganizationData(token, selected.id);
      } else {
        setOrganizationId("");
        setVehicles([]);
        setDrivers([]);
        setOrganizationBookings([]);
        setOrganizationTrips([]);
      }
    } catch (error) {
      setWorkspaceError(getApiErrorMessage(error));
    } finally {
      setLoadingWorkspace(false);
    }
  }

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    const body =
      authMode === "register"
        ? { fullName: fullName.trim(), email: email.trim(), password }
        : { email: email.trim(), password };

    try {
      const session = await apiRequest<AuthSession>(
        `/api/v1/auth/${authMode}`,
        { method: "POST", body },
      );
      setAccessToken(session.accessToken);
      setOwnerUserId(session.user.id);
      setOwnerName(session.user.fullName);
      setPassword("");
      await loadOrganizations(session.accessToken);
    } catch (error) {
      setAuthError(getApiErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleCreateOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingSetup(true);
    setOrganizationError("");
    try {
      const created = await apiRequest<{
        id: string;
        name: string;
      }>("/api/v1/organizations", {
        method: "POST",
        accessToken,
        body: { name: organizationName.trim() },
      });
      const organization: Organization = {
        ...created,
        membership_status: "ACTIVE",
        roles: ["TRANSPORT_COMPANY_OWNER"],
      };
      setOrganizations((current) => [...current, organization]);
      setOrganizationId(created.id);
      setVehicles([]);
      setDrivers([]);
      setOrganizationName("");
      await loadOrganizationData(accessToken, created.id);
    } catch (error) {
      setOrganizationError(getApiErrorMessage(error));
    } finally {
      setSavingSetup(false);
    }
  }

  async function handleCreateVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId) return;
    setSavingSetup(true);
    setVehicleError("");
    try {
      const vehicle = await apiRequest<Vehicle>(
        `/api/v1/organizations/${organizationId}/vehicles`,
        {
          method: "POST",
          accessToken,
          body: {
            registrationNumber: vehicleRegistration.trim(),
            vehicleType: vehicleType.trim(),
            maxLoadKg: Number(vehicleCapacity),
          },
        },
      );
      setVehicleRegistration("");
      setVehicles((current) => [vehicle, ...current]);
      setVehicleId(vehicle.id);
    } catch (error) {
      setVehicleError(getApiErrorMessage(error));
    } finally {
      setSavingSetup(false);
    }
  }

  async function handleRegisterDriver(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingSetup(true);
    setDriverError("");
    try {
      const driver = await apiRequest<Driver>("/api/v1/drivers/me", {
        method: "POST",
        accessToken,
        body: {
          licenceNumber: driverLicenceNumber.trim(),
          licenceClass: driverLicenceClass.trim(),
          ...(driverLicenceExpiry
            ? { licenceExpiresAt: driverLicenceExpiry }
            : {}),
        },
      });
      setDriverLicenceNumber("");
      setDriverId(driver.id);
      if (organizationId) {
        await loadOrganizationData(accessToken, organizationId);
        setDriverId(driver.id);
      }
    } catch (error) {
      setDriverError(getApiErrorMessage(error));
    } finally {
      setSavingSetup(false);
    }
  }

  async function handleAssignDriver(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId || !driverId || !vehicleId) return;
    setSavingSetup(true);
    setAssignmentError("");
    try {
      await apiRequest(
        `/api/v1/organizations/${organizationId}/driver-assignments`,
        {
          method: "POST",
          accessToken,
          body: { driverId, vehicleId },
        },
      );
      await loadOrganizationData(accessToken, organizationId);
    } catch (error) {
      setAssignmentError(getApiErrorMessage(error));
    } finally {
      setSavingSetup(false);
    }
  }

  async function handleInviteDriver(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId) return;
    setSavingSetup(true);
    setInviteError("");
    setInviteSuccess("");
    try {
      const invitation = await apiRequest<{ email: string }>(
        `/api/v1/organizations/${organizationId}/invitations`,
        {
          method: "POST",
          accessToken,
          body: { email: inviteEmail.trim(), role: "DRIVER" },
        },
      );
      setInviteSuccess(
        `Invitation sent to ${invitation.email}. They can accept it in the driver portal.`,
      );
      setInviteEmail("");
    } catch (error) {
      setInviteError(getApiErrorMessage(error));
    } finally {
      setSavingSetup(false);
    }
  }

  async function publishDraft(tripId: string) {
    if (!organizationId) return;
    setSavingTrip(true);
    setTripError("");
    try {
      await apiRequest(
        `/api/v1/organizations/${organizationId}/trips/${tripId}/publish`,
        { method: "POST", accessToken },
      );
      setDraftTripId("");
      setTripSuccess("Your trip is published and can now appear in searches.");
      void loadOrganizationTrips(accessToken, organizationId);
    } catch (error) {
      setTripError(getApiErrorMessage(error));
    } finally {
      setSavingTrip(false);
    }
  }

  async function handlePublishTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId || !vehicleId || !driverId) return;
    if (!driverAlreadyAssigned) {
      setTripError(
        "Assign the selected driver to this truck before publishing.",
      );
      return;
    }
    setSavingTrip(true);
    setTripError("");
    setTripSuccess("");

    try {
      const draft = await apiRequest<CreatedTrip>(
        `/api/v1/organizations/${organizationId}/trips`,
        {
          method: "POST",
          accessToken,
          body: {
            vehicleId,
            driverId,
            departureAt: new Date(departureAt).toISOString(),
            estimatedArrivalAt: new Date(arrivalAt).toISOString(),
            availableCapacityKg: Number(tripCapacity),
            stops: [{ name: origin.trim() }, { name: destination.trim() }],
          },
        },
      );
      setDraftTripId(draft.id);
      await publishDraft(draft.id);
    } catch (error) {
      setTripError(getApiErrorMessage(error));
    } finally {
      setSavingTrip(false);
    }
  }

  async function handleSubmitQuote(
    event: FormEvent<HTMLFormElement>,
    bookingId: string,
  ) {
    event.preventDefault();
    const amount = Number(quoteAmounts[bookingId]);
    const amountMinor = Math.round(amount * 100);
    if (
      !Number.isFinite(amount) ||
      amount < 0 ||
      !Number.isSafeInteger(amountMinor)
    ) {
      setOrganizationBookingsError("Enter a valid quote amount in KSH.");
      return;
    }

    setSavingQuoteBookingId(bookingId);
    setOrganizationBookingsError("");
    setOrganizationBookingsSuccess("");
    try {
      const quote = await apiRequest<{
        id: string;
        amount_minor: number | string;
        currency: string;
        status: string;
        valid_until: string;
      }>(`/api/v1/bookings/${bookingId}/quotes`, {
        method: "POST",
        accessToken,
        body: { amountMinor, currency: "KES" },
      });
      setOrganizationBookings((current) =>
        current.map((booking) =>
          booking.id === bookingId
            ? {
                ...booking,
                status: "QUOTED",
                quote_id: quote.id,
                quote_amount_minor: quote.amount_minor,
                quote_currency: quote.currency,
                quote_status: quote.status,
                quote_valid_until: quote.valid_until,
              }
            : booking,
        ),
      );
      setOrganizationBookingsSuccess("Quote sent to the customer.");
      await loadOrganizationBookings(accessToken, organizationId);
    } catch (error) {
      setOrganizationBookingsError(getApiErrorMessage(error));
    } finally {
      setSavingQuoteBookingId(null);
    }
  }

  async function transitionTrip(trip: OrganizationTrip) {
    const action = trip.status === "PUBLISHED" ? "start" : "complete";
    setTransitioningTripId(trip.id);
    setOrganizationTripsError("");
    try {
      const updated = await apiRequest<{ id: string; status: string }>(
        `/api/v1/trips/${trip.id}/${action}`,
        { method: "POST", accessToken },
      );
      setOrganizationTrips((current) =>
        current.map((item) =>
          item.id === trip.id ? { ...item, status: updated.status } : item,
        ),
      );
      await loadOrganizationTrips(accessToken, organizationId);
    } catch (error) {
      const message = getApiErrorMessage(error);
      await loadOrganizationTrips(accessToken, organizationId);
      setOrganizationTripsError(message);
    } finally {
      setTransitioningTripId(null);
    }
  }

  function signOut() {
    setAccessToken("");
    setOwnerUserId("");
    setOwnerName("");
    setOrganizations([]);
    setOrganizationId("");
    setVehicles([]);
    setDrivers([]);
    setOrganizationBookings([]);
    setOrganizationBookingsError("");
    setOrganizationBookingsSuccess("");
    setOrganizationTrips([]);
    setOrganizationTripsError("");
    setAuthError("");
    setWorkspaceError("");
  }

  return (
    <div className="ownerDashboard">
      <div className="ownerDashboardHeader">
        <div>
          <p className="cargoPreviewKicker">TRUCK OWNER / TRANSPORTER</p>
          <h3>Publish a trip</h3>
        </div>
        {accessToken && (
          <button className="driverSignOut" type="button" onClick={signOut}>
            Sign out
          </button>
        )}
      </div>

      {!accessToken ? (
        <form className="ownerAuthForm" onSubmit={handleSignIn}>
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
          <label>
            <span>Password</span>
            <input
              type="password"
              autoComplete={
                authMode === "register" ? "new-password" : "current-password"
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
                At least 12 characters with uppercase, lowercase, and a number.
              </small>
            )}
          </label>
          {authError && (
            <p className="liveError" role="alert">
              {authError}
            </p>
          )}
          <button
            className="button buttonDark ownerSubmitButton"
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
        <div className="ownerWorkspace">
          <div className="ownerWelcome">
            <span>Signed in as {ownerName}</span>
            {activeOrganizations.length > 1 && (
              <label>
                <span>Organization</span>
                <select
                  value={organizationId}
                  onChange={(event) => {
                    const id = event.target.value;
                    setOrganizationId(id);
                    setVehicles([]);
                    setDrivers([]);
                    void loadOrganizationData(accessToken, id);
                  }}
                >
                  {activeOrganizations.map((organization) => (
                    <option key={organization.id} value={organization.id}>
                      {organization.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {workspaceError && (
            <p className="liveError" role="alert">
              {workspaceError}
            </p>
          )}

          {loadingWorkspace ? (
            <p className="ownerEmptyState">Loading your transporter setup...</p>
          ) : !organizationId ? (
            <form
              className="ownerSetupForm"
              onSubmit={handleCreateOrganization}
            >
              <h4>Set up your transport business</h4>
              <p>
                Create an organization to manage your truck, driver, and
                published trips.
              </p>
              <label>
                <span>Business or owner name</span>
                <input
                  required
                  minLength={2}
                  value={organizationName}
                  onChange={(event) => setOrganizationName(event.target.value)}
                />
              </label>
              {organizationError && (
                <p className="liveError" role="alert">
                  {organizationError}
                </p>
              )}
              <button
                className="button buttonDark ownerSubmitButton"
                type="submit"
                disabled={savingSetup}
              >
                {savingSetup ? "Creating..." : "Create organization"}
              </button>
            </form>
          ) : (
            <>
              <div className="ownerSetupGrid">
                <details className="ownerSetupCard">
                  <summary>Add a truck</summary>
                  <form onSubmit={handleCreateVehicle}>
                    <label>
                      <span>Registration number</span>
                      <input
                        required
                        minLength={3}
                        value={vehicleRegistration}
                        onChange={(event) =>
                          setVehicleRegistration(event.target.value)
                        }
                      />
                    </label>
                    <label>
                      <span>Vehicle type</span>
                      <input
                        required
                        minLength={2}
                        value={vehicleType}
                        onChange={(event) => setVehicleType(event.target.value)}
                      />
                    </label>
                    <label>
                      <span>Maximum load (kg)</span>
                      <input
                        type="number"
                        required
                        min="1"
                        max="100000"
                        value={vehicleCapacity}
                        onChange={(event) =>
                          setVehicleCapacity(event.target.value)
                        }
                      />
                    </label>
                    {vehicleError && (
                      <p className="liveError" role="alert">
                        {vehicleError}
                      </p>
                    )}
                    <button type="submit" disabled={savingSetup}>
                      {savingSetup ? "Saving..." : "Add truck"}
                    </button>
                  </form>
                </details>

                {ownDriver ? (
                  <p className="ownerInlineSuccess">
                    Your driver profile is registered as {ownDriver.full_name}.
                    Assign it to a truck before publishing.
                  </p>
                ) : (
                  <details className="ownerSetupCard">
                    <summary>Register yourself as a driver</summary>
                    <p>
                      If you own and drive this truck, register your licence
                      here.
                    </p>
                    <form onSubmit={handleRegisterDriver}>
                      <label>
                        <span>Licence number</span>
                        <input
                          required
                          minLength={3}
                          value={driverLicenceNumber}
                          onChange={(event) =>
                            setDriverLicenceNumber(event.target.value)
                          }
                        />
                      </label>
                      <label>
                        <span>Licence class</span>
                        <input
                          value={driverLicenceClass}
                          onChange={(event) =>
                            setDriverLicenceClass(event.target.value)
                          }
                        />
                      </label>
                      <label>
                        <span>Licence expiry (optional)</span>
                        <input
                          type="date"
                          value={driverLicenceExpiry}
                          onChange={(event) =>
                            setDriverLicenceExpiry(event.target.value)
                          }
                        />
                      </label>
                      {driverError && (
                        <p className="liveError" role="alert">
                          {driverError}
                        </p>
                      )}
                      <button type="submit" disabled={savingSetup}>
                        {savingSetup ? "Saving..." : "Register driver profile"}
                      </button>
                    </form>
                  </details>
                )}
                <details className="ownerSetupCard">
                  <summary>Invite another driver</summary>
                  <p>
                    The driver needs an account first. They can create one in
                    the driver portal, then accept your invitation there.
                  </p>
                  <form onSubmit={handleInviteDriver}>
                    <label>
                      <span>Driver account email</span>
                      <input
                        type="email"
                        autoComplete="email"
                        required
                        value={inviteEmail}
                        onChange={(event) => setInviteEmail(event.target.value)}
                      />
                    </label>
                    {inviteError && (
                      <p className="liveError" role="alert">
                        {inviteError}
                      </p>
                    )}
                    {inviteSuccess && (
                      <p className="ownerInlineSuccess" role="status">
                        {inviteSuccess}
                      </p>
                    )}
                    <button type="submit" disabled={savingSetup}>
                      {savingSetup ? "Sending..." : "Invite driver"}
                    </button>
                  </form>
                </details>
              </div>

              {vehicles.length > 0 && drivers.length > 0 && (
                <form
                  className="ownerAssignmentForm"
                  onSubmit={handleAssignDriver}
                >
                  <h4>Assign a driver to a truck</h4>
                  <label>
                    <span>Truck</span>
                    <select
                      required
                      value={vehicleId}
                      onChange={(event) => setVehicleId(event.target.value)}
                    >
                      {activeVehicles.map((vehicle) => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.registration_number} · {vehicle.vehicle_type}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Driver</span>
                    <select
                      required
                      value={driverId}
                      onChange={(event) => setDriverId(event.target.value)}
                    >
                      {drivers.map((driver) => (
                        <option key={driver.id} value={driver.id}>
                          {driver.full_name} · licence {driver.licence_number}
                        </option>
                      ))}
                    </select>
                  </label>
                  {assignmentError && (
                    <p className="liveError" role="alert">
                      {assignmentError}
                    </p>
                  )}
                  {driverAlreadyAssigned ? (
                    <p className="ownerInlineSuccess">
                      This driver is already assigned to the selected truck.
                    </p>
                  ) : (
                    <button type="submit" disabled={savingSetup}>
                      {savingSetup ? "Assigning..." : "Assign driver"}
                    </button>
                  )}
                </form>
              )}

              {vehicles.length === 0 && (
                <p className="ownerEmptyState">
                  Add a truck before creating a trip.
                </p>
              )}
              {drivers.length === 0 && (
                <p className="ownerEmptyState">
                  Register yourself as the driver, or add an organization driver
                  before publishing a trip.
                </p>
              )}

              <form className="ownerTripForm" onSubmit={handlePublishTrip}>
                <div>
                  <p className="cargoPreviewKicker">NEW ROUTE</p>
                  <h4>Where is the truck going?</h4>
                </div>
                <div className="ownerTripGrid">
                  <label>
                    <span>Origin</span>
                    <input
                      required
                      minLength={2}
                      value={origin}
                      onChange={(event) => setOrigin(event.target.value)}
                      placeholder="Nairobi"
                    />
                  </label>
                  <label>
                    <span>Destination</span>
                    <input
                      required
                      minLength={2}
                      value={destination}
                      onChange={(event) => setDestination(event.target.value)}
                      placeholder="Nyahururu"
                    />
                  </label>
                  <label>
                    <span>Departure</span>
                    <input
                      type="datetime-local"
                      required
                      value={departureAt}
                      onChange={(event) => setDepartureAt(event.target.value)}
                    />
                  </label>
                  <label>
                    <span>Estimated arrival</span>
                    <input
                      type="datetime-local"
                      required
                      value={arrivalAt}
                      onChange={(event) => setArrivalAt(event.target.value)}
                    />
                  </label>
                  <label>
                    <span>Capacity offered (kg)</span>
                    <input
                      type="number"
                      required
                      min="1"
                      max={selectedVehicle?.max_load_kg ?? 100000}
                      value={tripCapacity}
                      onChange={(event) => setTripCapacity(event.target.value)}
                    />
                  </label>
                  <label>
                    <span>Truck</span>
                    <select
                      required
                      value={vehicleId}
                      onChange={(event) => setVehicleId(event.target.value)}
                    >
                      {activeVehicles.map((vehicle) => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.registration_number} · max{" "}
                          {Number(vehicle.max_load_kg).toLocaleString()} kg
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="ownerTripGridWide">
                    <span>Assigned driver</span>
                    <select
                      required
                      value={driverId}
                      onChange={(event) => setDriverId(event.target.value)}
                    >
                      {drivers.map((driver) => (
                        <option key={driver.id} value={driver.id}>
                          {driver.full_name} · {driver.verification_status}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {tripError && (
                  <p className="liveError" role="alert">
                    {tripError}
                  </p>
                )}
                {tripSuccess && (
                  <p className="liveSuccess" role="status">
                    {tripSuccess}
                  </p>
                )}
                {drivers.length > 0 &&
                  vehicles.length > 0 &&
                  !driverAlreadyAssigned && (
                    <p className="ownerEmptyState">
                      Assign the selected driver to the selected truck above
                      before publishing.
                    </p>
                  )}
                {draftTripId && (
                  <button
                    className="ownerPublishDraft"
                    type="button"
                    onClick={() => void publishDraft(draftTripId)}
                    disabled={savingTrip}
                  >
                    {savingTrip ? "Publishing..." : "Publish saved draft"}
                  </button>
                )}
                <button
                  className="button buttonDark ownerSubmitButton"
                  type="submit"
                  disabled={
                    savingTrip ||
                    !vehicleId ||
                    !driverId ||
                    activeVehicles.length === 0 ||
                    !driverAlreadyAssigned ||
                    drivers.length === 0
                  }
                >
                  {savingTrip ? "Publishing..." : "Publish trip"}
                </button>
              </form>
            </>
          )}
          {organizationId && (
            <section
              className="ownerBookingSection"
              aria-labelledby="owner-trips-title"
            >
              <div className="ownerBookingHeader">
                <div>
                  <p className="cargoPreviewKicker">TRIP OPERATIONS</p>
                  <h4 id="owner-trips-title">Your trips</h4>
                </div>
                <button
                  className="driverRefresh"
                  type="button"
                  onClick={() =>
                    void loadOrganizationTrips(accessToken, organizationId)
                  }
                  disabled={loadingOrganizationTrips}
                >
                  {loadingOrganizationTrips ? "Refreshing..." : "Refresh"}
                </button>
              </div>
              <p className="driverHelpText">
                Trips can be completed once all active cargo has been delivered.
              </p>
              {organizationTripsError && (
                <p className="liveError" role="alert">
                  {organizationTripsError}
                </p>
              )}
              {loadingOrganizationTrips && organizationTrips.length === 0 ? (
                <p className="ownerEmptyState">Loading your trips...</p>
              ) : organizationTrips.length === 0 ? (
                <p className="ownerEmptyState">
                  No trips for this transporter yet. Publish one above to get
                  started.
                </p>
              ) : (
                <div className="driverBookingList">
                  {organizationTrips.map((trip) => {
                    const bookingCount = organizationBookings.filter(
                      (booking) => booking.trip_id === trip.id,
                    ).length;
                    return (
                      <article className="driverBookingCard" key={trip.id}>
                        <div className="driverBookingTopline">
                          <span className="driverBookingStatus">
                            {trip.status.replaceAll("_", " ")}
                          </span>
                          <span>
                            {bookingCount}{" "}
                            {bookingCount === 1 ? "booking" : "bookings"}
                          </span>
                        </div>
                        <h4>
                          {trip.origin_text} to {trip.destination_text}
                        </h4>
                        <p className="driverBookingDate">
                          Departs {formatOwnerDate(trip.departure_at)}
                          {trip.estimated_arrival_at &&
                            ` · ETA ${formatOwnerDate(trip.estimated_arrival_at)}`}
                        </p>
                        <p className="driverBookingCargo">
                          {Number(trip.available_capacity_kg).toLocaleString()}{" "}
                          kg capacity
                        </p>
                        {["PUBLISHED", "IN_PROGRESS"].includes(trip.status) && (
                          <div className="driverBookingActions">
                            <button
                              className="driverAcceptButton"
                              type="button"
                              disabled={transitioningTripId !== null}
                              onClick={() => void transitionTrip(trip)}
                            >
                              {transitioningTripId === trip.id
                                ? trip.status === "PUBLISHED"
                                  ? "Starting..."
                                  : "Completing..."
                                : trip.status === "PUBLISHED"
                                  ? "Start trip"
                                  : "Complete trip"}
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          {organizationId && (
            <section
              className="ownerBookingSection"
              aria-labelledby="owner-bookings-title"
            >
              <div className="ownerBookingHeader">
                <div>
                  <p className="cargoPreviewKicker">CUSTOMER REQUESTS</p>
                  <h4 id="owner-bookings-title">Booking inbox</h4>
                </div>
                <button
                  className="driverRefresh"
                  type="button"
                  onClick={() =>
                    void loadOrganizationBookings(accessToken, organizationId)
                  }
                  disabled={loadingOrganizationBookings}
                >
                  {loadingOrganizationBookings ? "Refreshing..." : "Refresh"}
                </button>
              </div>
              {organizationBookingsError && (
                <p className="liveError" role="alert">
                  {organizationBookingsError}
                </p>
              )}
              {organizationBookingsSuccess && (
                <p className="liveSuccess" role="status">
                  {organizationBookingsSuccess}
                </p>
              )}
              {loadingOrganizationBookings &&
              organizationBookings.length === 0 ? (
                <p className="ownerEmptyState">Loading booking requests...</p>
              ) : organizationBookings.length === 0 ? (
                <p className="ownerEmptyState">
                  No customer requests for this transporter yet.
                </p>
              ) : (
                <div className="driverBookingList">
                  {organizationBookings.map((booking) => (
                    <article className="driverBookingCard" key={booking.id}>
                      <div className="driverBookingTopline">
                        <span className="driverBookingStatus">
                          {booking.status.replaceAll("_", " ")}
                        </span>
                        <span>Customer: {booking.customer_name}</span>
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
                        Departs {formatOwnerDate(booking.departure_at)}
                      </p>
                      {booking.reservation_expires_at &&
                        ["PENDING", "QUOTED"].includes(booking.status) && (
                          <p className="driverBookingExpiry">
                            Capacity hold expires{" "}
                            {formatOwnerDate(booking.reservation_expires_at)}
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
                      {booking.status === "PENDING" && (
                        <form
                          className="ownerQuoteForm"
                          onSubmit={(event) =>
                            void handleSubmitQuote(event, booking.id)
                          }
                        >
                          <label>
                            <span>Offer a price (KSH)</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              required
                              value={quoteAmounts[booking.id] ?? ""}
                              onChange={(event) =>
                                setQuoteAmounts((current) => ({
                                  ...current,
                                  [booking.id]: event.target.value,
                                }))
                              }
                            />
                          </label>
                          <button
                            className="driverAcceptButton"
                            type="submit"
                            disabled={savingQuoteBookingId !== null}
                          >
                            {savingQuoteBookingId === booking.id
                              ? "Sending..."
                              : "Send quote"}
                          </button>
                        </form>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
      <p className="liveMarketplaceNote">
        Manage transporter operations, trip schedules, driver assignments, and
        customer bookings in one workspace.
      </p>
    </div>
  );
}
