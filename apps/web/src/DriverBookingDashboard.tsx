import { useState, type FormEvent } from "react";

import { apiRequest, getApiErrorMessage } from "./api";

type AuthSession = {
  accessToken: string;
  user: {
    fullName: string;
  };
};

type Organization = {
  id: string;
  name: string;
  membership_status: string;
  roles: string[];
};

type DriverProfile = {
  id: string;
  licence_number: string;
  licence_class: string | null;
  licence_expires_at: string | null;
  verification_status: string;
};

type DriverBooking = {
  id: string;
  trip_id: string;
  status: string;
  trip_status: string;
  customer_name: string;
  origin_text: string;
  destination_text: string;
  departure_at: string;
  pickup_stop: string;
  delivery_stop: string;
  cargo_category_code: string;
  cargo_description: string;
  weight_kg: number;
  pickup_instructions: string | null;
  delivery_instructions: string | null;
  reservation_expires_at: string | null;
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(value));
}

export function DriverBookingDashboard() {
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [driverName, setDriverName] = useState("");
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [driverProfile, setDriverProfile] = useState<DriverProfile | null>(
    null,
  );
  const [bookings, setBookings] = useState<DriverBooking[]>([]);
  const [licenceNumber, setLicenceNumber] = useState("");
  const [licenceClass, setLicenceClass] = useState("C");
  const [licenceExpiry, setLicenceExpiry] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [authError, setAuthError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  async function loadBookings(token: string) {
    setLoadingBookings(true);
    setRequestError("");
    try {
      const result = await apiRequest<DriverBooking[]>(
        "/api/v1/drivers/me/bookings",
        { accessToken: token },
      );
      setBookings(result);
    } catch (error) {
      setRequestError(getApiErrorMessage(error));
    } finally {
      setLoadingBookings(false);
    }
  }

  async function loadWorkspace(token: string) {
    setLoadingWorkspace(true);
    setRequestError("");
    try {
      const [organizationResult, profileResult] = await Promise.all([
        apiRequest<Organization[]>("/api/v1/organizations", {
          accessToken: token,
        }),
        apiRequest<DriverProfile | null>("/api/v1/drivers/me", {
          accessToken: token,
        }),
      ]);
      setOrganizations(organizationResult);
      setDriverProfile(profileResult);
      if (profileResult) {
        await loadBookings(token);
      } else {
        setBookings([]);
      }
    } catch (error) {
      setRequestError(getApiErrorMessage(error));
    } finally {
      setLoadingWorkspace(false);
    }
  }

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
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
      setDriverName(session.user.fullName);
      setPassword("");
      await loadWorkspace(session.accessToken);
    } catch (error) {
      setAuthError(getApiErrorMessage(error));
    } finally {
      setAuthLoading(false);
    }
  }

  async function acceptInvitation(organizationId: string) {
    setRequestError("");
    try {
      await apiRequest(
        `/api/v1/organizations/${organizationId}/invitations/accept`,
        {
          method: "POST",
          accessToken,
        },
      );
      await loadWorkspace(accessToken);
    } catch (error) {
      setRequestError(getApiErrorMessage(error));
    }
  }

  async function registerDriverProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setRequestError("");
    setProfileSuccess("");
    try {
      const profile = await apiRequest<DriverProfile>("/api/v1/drivers/me", {
        method: "POST",
        accessToken,
        body: {
          licenceNumber: licenceNumber.trim(),
          licenceClass: licenceClass.trim(),
          ...(licenceExpiry ? { licenceExpiresAt: licenceExpiry } : {}),
        },
      });
      setDriverProfile(profile);
      setLicenceNumber("");
      setProfileSuccess(
        "Driver profile created. Sign out and sign in again to activate driver access.",
      );
    } catch (error) {
      setRequestError(getApiErrorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleDecision(
    bookingId: string,
    decision: "accept" | "reject",
  ) {
    setBusyBookingId(bookingId);
    setRequestError("");
    try {
      const result = await apiRequest<{ status: string }>(
        `/api/v1/bookings/${bookingId}/${decision}`,
        { method: "POST", accessToken },
      );
      setBookings((current) =>
        current.map((booking) =>
          booking.id === bookingId
            ? { ...booking, status: result.status }
            : booking,
        ),
      );
    } catch (error) {
      const message = getApiErrorMessage(error);
      await loadBookings(accessToken);
      setRequestError(message);
    } finally {
      setBusyBookingId(null);
    }
  }

  async function handleTripStart(tripId: string) {
    setBusyBookingId(`trip:${tripId}`);
    setRequestError("");
    try {
      await apiRequest(`/api/v1/trips/${tripId}/start`, {
        method: "POST",
        accessToken,
      });
      setBookings((current) =>
        current.map((booking) =>
          booking.trip_id === tripId
            ? { ...booking, trip_status: "IN_PROGRESS" }
            : booking,
        ),
      );
    } catch (error) {
      const message = getApiErrorMessage(error);
      await loadBookings(accessToken);
      setRequestError(message);
    } finally {
      setBusyBookingId(null);
    }
  }

  async function handleFulfilment(
    bookingId: string,
    action: "collect" | "deliver",
  ) {
    setBusyBookingId(bookingId);
    setRequestError("");
    try {
      const result = await apiRequest<{ status: string }>(
        `/api/v1/bookings/${bookingId}/${action}`,
        { method: "POST", accessToken },
      );
      setBookings((current) =>
        current.map((booking) =>
          booking.id === bookingId
            ? { ...booking, status: result.status }
            : booking,
        ),
      );
    } catch (error) {
      const message = getApiErrorMessage(error);
      await loadBookings(accessToken);
      setRequestError(message);
    } finally {
      setBusyBookingId(null);
    }
  }

  function signOut() {
    setAccessToken("");
    setDriverName("");
    setOrganizations([]);
    setDriverProfile(null);
    setBookings([]);
    setAuthError("");
    setRequestError("");
    setProfileSuccess("");
  }

  const pendingDriverInvitations = organizations.filter(
    (organization) =>
      organization.membership_status === "INVITED" &&
      organization.roles.includes("DRIVER"),
  );
  const activeDriverMemberships = organizations.filter(
    (organization) =>
      organization.membership_status === "ACTIVE" &&
      organization.roles.includes("DRIVER"),
  );

  return (
    <div className="driverDashboard">
      <div className="driverDashboardHeader">
        <div>
          <p className="cargoPreviewKicker">DRIVER PORTAL</p>
          <h3>Booking requests for your trips</h3>
        </div>
        {accessToken && (
          <button className="driverSignOut" type="button" onClick={signOut}>
            Sign out
          </button>
        )}
      </div>

      {!accessToken ? (
        <form className="driverSignInForm" onSubmit={handleAuth}>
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
          <button
            className="button buttonDark driverSignInButton"
            type="submit"
            disabled={authLoading}
          >
            {authLoading
              ? "Please wait..."
              : authMode === "register"
                ? "Create account"
                : "Sign in"}
          </button>
          {authError && (
            <p className="liveError" role="alert">
              {authError}
            </p>
          )}
          <p className="driverHelpText">
            Create an account first, then ask the truck owner to invite this
            email as a driver. Accept the invitation here and add your licence
            details. If you also own the truck, use the same account.
          </p>
        </form>
      ) : (
        <div className="driverBookings">
          <div className="driverWelcome">
            <span>Signed in as {driverName}</span>
            <button
              className="driverRefresh"
              type="button"
              onClick={() => void loadWorkspace(accessToken)}
              disabled={loadingWorkspace || loadingBookings}
            >
              {loadingWorkspace || loadingBookings
                ? "Refreshing..."
                : "Refresh"}
            </button>
          </div>
          {requestError && (
            <p className="liveError" role="alert">
              {requestError}
            </p>
          )}
          {loadingWorkspace && (
            <p className="driverEmptyState">Loading your driver workspace...</p>
          )}
          {!loadingWorkspace && pendingDriverInvitations.length > 0 && (
            <div className="driverBookingList">
              {pendingDriverInvitations.map((organization) => (
                <article className="driverBookingCard" key={organization.id}>
                  <div className="driverBookingTopline">
                    <span className="driverBookingStatus">INVITATION</span>
                  </div>
                  <h4>{organization.name}</h4>
                  <p className="driverHelpText">
                    This transporter invited you to join as a driver.
                  </p>
                  <div className="driverBookingActions">
                    <button
                      className="driverAcceptButton"
                      type="button"
                      onClick={() => void acceptInvitation(organization.id)}
                    >
                      Accept invitation
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
          {!loadingWorkspace &&
            !driverProfile &&
            activeDriverMemberships.length > 0 && (
              <form
                className="driverSignInForm driverProfileForm"
                onSubmit={registerDriverProfile}
              >
                <h4>Register your driver profile</h4>
                <p className="driverHelpText">
                  You have joined {activeDriverMemberships[0]!.name}. Enter your
                  licence details so the owner can assign you to a truck.
                </p>
                <label>
                  <span>Licence number</span>
                  <input
                    required
                    minLength={3}
                    value={licenceNumber}
                    onChange={(event) => setLicenceNumber(event.target.value)}
                  />
                </label>
                <label>
                  <span>Licence class</span>
                  <input
                    value={licenceClass}
                    onChange={(event) => setLicenceClass(event.target.value)}
                  />
                </label>
                <label>
                  <span>Licence expiry (optional)</span>
                  <input
                    type="date"
                    value={licenceExpiry}
                    onChange={(event) => setLicenceExpiry(event.target.value)}
                  />
                </label>
                <button
                  className="button buttonDark driverSignInButton"
                  type="submit"
                  disabled={savingProfile}
                >
                  {savingProfile ? "Saving..." : "Register driver profile"}
                </button>
              </form>
            )}
          {profileSuccess && (
            <p className="liveSuccess" role="status">
              {profileSuccess}
            </p>
          )}
          {!loadingWorkspace &&
            !driverProfile &&
            pendingDriverInvitations.length === 0 &&
            activeDriverMemberships.length === 0 && (
              <p className="driverEmptyState">
                No driver invitation yet. Ask the transporter to invite this
                email, then refresh this page.
              </p>
            )}
          {!loadingWorkspace && driverProfile && (
            <>
              {loadingBookings && bookings.length === 0 ? (
                <p className="driverEmptyState">Loading assigned requests...</p>
              ) : bookings.length === 0 ? (
                <p className="driverEmptyState">
                  No active cargo requests are assigned to your trips.
                </p>
              ) : (
                <div className="driverBookingList">
                  {bookings.map((booking) => (
                    <article className="driverBookingCard" key={booking.id}>
                      <div className="driverBookingTopline">
                        <span className="driverBookingStatus">
                          {booking.status.replaceAll("_", " ")}
                        </span>
                        <span>Customer: {booking.customer_name}</span>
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
                      {booking.pickup_instructions && (
                        <p className="driverBookingCargo">
                          Pickup: {booking.pickup_instructions}
                        </p>
                      )}
                      {booking.delivery_instructions && (
                        <p className="driverBookingCargo">
                          Delivery: {booking.delivery_instructions}
                        </p>
                      )}
                      <p className="driverBookingDate">
                        Departs {formatDate(booking.departure_at)}
                      </p>
                      {(booking.status === "PENDING" ||
                        booking.status === "QUOTED") && (
                        <>
                          {booking.reservation_expires_at && (
                            <p className="driverBookingExpiry">
                              Request hold expires{" "}
                              {formatDate(booking.reservation_expires_at)}
                            </p>
                          )}
                          <div className="driverBookingActions">
                            <button
                              className="driverAcceptButton"
                              type="button"
                              disabled={busyBookingId !== null}
                              onClick={() =>
                                void handleDecision(booking.id, "accept")
                              }
                            >
                              {busyBookingId === booking.id
                                ? "Saving..."
                                : "Accept request"}
                            </button>
                            <button
                              className="driverRejectButton"
                              type="button"
                              disabled={busyBookingId !== null}
                              onClick={() =>
                                void handleDecision(booking.id, "reject")
                              }
                            >
                              Reject
                            </button>
                          </div>
                        </>
                      )}
                      {booking.status === "CONFIRMED" &&
                        booking.trip_status === "PUBLISHED" && (
                          <div className="driverBookingActions">
                            <button
                              className="driverAcceptButton"
                              type="button"
                              disabled={busyBookingId !== null}
                              onClick={() =>
                                void handleTripStart(booking.trip_id)
                              }
                            >
                              {busyBookingId === `trip:${booking.trip_id}`
                                ? "Starting trip..."
                                : "Start trip"}
                            </button>
                          </div>
                        )}
                      {booking.status === "CONFIRMED" &&
                        booking.trip_status === "IN_PROGRESS" && (
                          <div className="driverBookingActions">
                            <button
                              className="driverAcceptButton"
                              type="button"
                              disabled={busyBookingId !== null}
                              onClick={() =>
                                void handleFulfilment(booking.id, "collect")
                              }
                            >
                              {busyBookingId === booking.id
                                ? "Saving..."
                                : "Mark cargo picked up"}
                            </button>
                          </div>
                        )}
                      {booking.status === "COLLECTED" &&
                        booking.trip_status === "IN_PROGRESS" && (
                          <div className="driverBookingActions">
                            <button
                              className="driverAcceptButton"
                              type="button"
                              disabled={busyBookingId !== null}
                              onClick={() =>
                                void handleFulfilment(booking.id, "deliver")
                              }
                            >
                              {busyBookingId === booking.id
                                ? "Saving..."
                                : "Mark cargo delivered"}
                            </button>
                          </div>
                        )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
