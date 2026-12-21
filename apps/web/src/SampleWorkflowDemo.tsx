import { useState, type FormEvent } from "react";

type DemoStage =
  | "draft"
  | "published"
  | "requested"
  | "quoted"
  | "quote-accepted"
  | "accepted"
  | "rejected"
  | "picked-up"
  | "delivered"
  | "complete";

const stageMessages: Record<DemoStage, string> = {
  draft: "Publish your trip to start the shipment journey.",
  published: "The trip is listed. A customer can now request cargo space.",
  requested:
    "The request is ready for a driver decision or a transporter price quote.",
  quoted:
    "The transporter sent a quote. The customer can review and accept it.",
  "quote-accepted":
    "The customer accepted the quote. The driver can now collect the cargo.",
  accepted: "The driver accepted the request. Next, record cargo pickup.",
  rejected: "The driver declined the request. The booking will not proceed.",
  "picked-up": "Cargo is on board. The driver can mark it delivered.",
  delivered: "The driver marked delivery. The customer can confirm receipt.",
  complete: "Delivery confirmed. The shipment is complete.",
};

function defaultDeparture(): string {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function formatDeparture(value: string): string {
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(value));
}

function formatKsh(value: number): string {
  return `KSH ${value.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function SampleWorkflowDemo() {
  const [stage, setStage] = useState<DemoStage>("draft");
  const [transporter, setTransporter] = useState("Nairobi Express Transport");
  const [registration, setRegistration] = useState("KDA 123A");
  const [origin, setOrigin] = useState("Nairobi");
  const [via, setVia] = useState("Nakuru");
  const [destination, setDestination] = useState("Nyahururu");
  const [departure, setDeparture] = useState(defaultDeparture);
  const [capacityKg, setCapacityKg] = useState("5000");
  const [pickup, setPickup] = useState("Nairobi");
  const [delivery, setDelivery] = useState("Nyahururu");
  const [cargoDescription, setCargoDescription] = useState("Household goods");
  const [weightKg, setWeightKg] = useState("500");
  const [quoteAmount, setQuoteAmount] = useState("12000");
  const [requestError, setRequestError] = useState("");

  const tripPublished = stage !== "draft";
  const requestSubmitted = !["draft", "published"].includes(stage);
  const requestAccepted = [
    "quote-accepted",
    "accepted",
    "picked-up",
    "delivered",
    "complete",
  ].includes(stage);
  const stops = [origin, via, destination];
  const departureSummary = formatDeparture(departure);

  function publishTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStage("published");
  }

  function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Number(weightKg) > Number(capacityKg)) {
      setRequestError(
        "Cargo weight cannot exceed the trip's offered capacity.",
      );
      return;
    }
    if (stops.indexOf(delivery) <= stops.indexOf(pickup)) {
      setRequestError("Choose a delivery stop that comes after pickup.");
      return;
    }
    setRequestError("");
    setStage("requested");
  }

  function sendQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!Number.isFinite(Number(quoteAmount)) || Number(quoteAmount) < 0) {
      setRequestError("Enter a valid quote amount in KSH.");
      return;
    }
    setRequestError("");
    setStage("quoted");
  }

  function resetWalkthrough() {
    setStage("draft");
    setRequestError("");
  }

  return (
    <section className="sampleWorkflow" aria-labelledby="sample-workflow-title">
      <div className="sampleWorkflowHeader">
        <div>
          <p className="cargoPreviewKicker">CLICK THROUGH THE WORKFLOW</p>
          <h3 id="sample-workflow-title">From published trip to delivery</h3>
        </div>
        <span className="cargoDemoBadge">SHIPMENT WORKFLOW</span>
      </div>

      <p className="sampleWorkflowNote">
        Follow the journey from offering truck capacity through cargo collection
        and confirmed delivery.
      </p>

      <div className="sampleWorkflowTrip">
        <div>
          <span className="sampleWorkflowRole">
            {tripPublished ? transporter : "OWNER · YOUR TRIP"}
          </span>
          <h4>{stops.join(" → ")}</h4>
          <p>
            {departureSummary} · {registration}
          </p>
        </div>
        <div className="sampleWorkflowCapacity">
          <span>Space offered</span>
          <strong>{Number(capacityKg).toLocaleString()} kg</strong>
        </div>
      </div>

      <p className="sampleWorkflowStatus" role="status" aria-live="polite">
        {stageMessages[stage]}
      </p>

      <div className="sampleWorkflowSteps">
        <article className={tripPublished ? "isComplete" : "isCurrent"}>
          <span className="sampleWorkflowNumber">01</span>
          <div>
            <p className="sampleWorkflowRole">OWNER</p>
            <h4>Publish the trip</h4>
            <p>
              Share the route, departure time, and available truck capacity.
            </p>
            {tripPublished ? (
              <span className="sampleWorkflowDone">
                Trip published · {registration}
              </span>
            ) : (
              <form className="sampleWorkflowForm" onSubmit={publishTrip}>
                <label>
                  Transport business
                  <input
                    required
                    value={transporter}
                    onChange={(event) => setTransporter(event.target.value)}
                  />
                </label>
                <label>
                  Truck registration
                  <input
                    required
                    value={registration}
                    onChange={(event) => setRegistration(event.target.value)}
                  />
                </label>
                <div className="sampleWorkflowFormRow sampleWorkflowRouteRow">
                  <label>
                    From
                    <input
                      required
                      value={origin}
                      onChange={(event) => {
                        setOrigin(event.target.value);
                        setPickup(event.target.value);
                      }}
                    />
                  </label>
                  <label>
                    Via
                    <input
                      required
                      value={via}
                      onChange={(event) => setVia(event.target.value)}
                    />
                  </label>
                  <label>
                    To
                    <input
                      required
                      value={destination}
                      onChange={(event) => {
                        setDestination(event.target.value);
                        setDelivery(event.target.value);
                      }}
                    />
                  </label>
                </div>
                <div className="sampleWorkflowFormRow">
                  <label>
                    Departure
                    <input
                      type="datetime-local"
                      required
                      value={departure}
                      onChange={(event) => setDeparture(event.target.value)}
                    />
                  </label>
                  <label>
                    Space offered (kg)
                    <input
                      type="number"
                      required
                      min="1"
                      max="100000"
                      value={capacityKg}
                      onChange={(event) => setCapacityKg(event.target.value)}
                    />
                  </label>
                </div>
                <button className="button buttonDark" type="submit">
                  Publish trip
                </button>
              </form>
            )}
          </div>
        </article>

        <article
          className={
            requestSubmitted
              ? stage === "rejected"
                ? "isRejected"
                : stage === "quoted"
                  ? "isCurrent"
                  : "isComplete"
              : tripPublished
                ? "isCurrent"
                : ""
          }
        >
          <span className="sampleWorkflowNumber">02</span>
          <div>
            <p className="sampleWorkflowRole">CUSTOMER</p>
            <h4>Request cargo space</h4>
            <p>
              {cargoDescription} · {Number(weightKg).toLocaleString()} kg ·{" "}
              {pickup} to {delivery}
            </p>
            {stage === "published" ? (
              <form className="sampleWorkflowForm" onSubmit={submitRequest}>
                <label>
                  Cargo description
                  <input
                    required
                    value={cargoDescription}
                    onChange={(event) =>
                      setCargoDescription(event.target.value)
                    }
                  />
                </label>
                <div className="sampleWorkflowFormRow">
                  <label>
                    Pickup
                    <select
                      value={pickup}
                      onChange={(event) => setPickup(event.target.value)}
                    >
                      {stops.map((stop, index) => (
                        <option key={`${stop}-${index}`} value={stop}>
                          {stop}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Delivery
                    <select
                      value={delivery}
                      onChange={(event) => setDelivery(event.target.value)}
                    >
                      {stops.map((stop, index) => (
                        <option key={`${stop}-${index}`} value={stop}>
                          {stop}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Cargo weight (kg)
                  <input
                    type="number"
                    required
                    min="1"
                    max={capacityKg}
                    value={weightKg}
                    onChange={(event) => setWeightKg(event.target.value)}
                  />
                </label>
                {requestError && (
                  <p className="liveError" role="alert">
                    {requestError}
                  </p>
                )}
                <button className="button buttonDark" type="submit">
                  Send booking request
                </button>
              </form>
            ) : stage === "quoted" ? (
              <div className="sampleWorkflowQuote">
                <p>Transporter quote: {formatKsh(Number(quoteAmount))}</p>
                <button
                  className="button buttonDark"
                  type="button"
                  onClick={() => setStage("quote-accepted")}
                >
                  Accept quote
                </button>
              </div>
            ) : requestSubmitted ? (
              <span
                className={
                  stage === "rejected"
                    ? "sampleWorkflowRejected"
                    : "sampleWorkflowDone"
                }
              >
                {stage === "rejected"
                  ? "Request declined"
                  : [
                        "quote-accepted",
                        "accepted",
                        "picked-up",
                        "delivered",
                        "complete",
                      ].includes(stage)
                    ? "Booking confirmed"
                    : "Request sent"}
              </span>
            ) : (
              <span className="sampleWorkflowWaiting">
                Available after the trip is published
              </span>
            )}
          </div>
        </article>

        <article
          className={
            stage === "rejected"
              ? "isRejected"
              : [
                    "requested",
                    "accepted",
                    "quote-accepted",
                    "picked-up",
                  ].includes(stage)
                ? "isCurrent"
                : ["quoted", "delivered", "complete"].includes(stage)
                  ? "isComplete"
                  : ""
          }
        >
          <span className="sampleWorkflowNumber">03</span>
          <div>
            <p className="sampleWorkflowRole">
              {stage === "requested" || stage === "quoted"
                ? "TRANSPORTER / DRIVER"
                : "DRIVER"}
            </p>
            <h4>Review and move the cargo</h4>
            <p>
              {stage === "requested"
                ? `${cargoDescription} · ${Number(weightKg).toLocaleString()} kg · ${pickup} to ${delivery}`
                : stage === "quoted"
                  ? "The quote is waiting for the customer to accept."
                  : stage === "accepted" || stage === "quote-accepted"
                    ? `${cargoDescription} · ${Number(weightKg).toLocaleString()} kg · ${pickup} to ${delivery}`
                    : stage === "picked-up"
                      ? "Cargo collected. Confirm delivery after the trip."
                      : "See the customer request, then accept or decline it."}
            </p>
            {stage === "requested" ? (
              <>
                <div className="sampleWorkflowActions">
                  <button
                    className="driverAcceptButton"
                    type="button"
                    onClick={() => setStage("accepted")}
                  >
                    Accept request
                  </button>
                  <button
                    className="driverRejectButton"
                    type="button"
                    onClick={() => setStage("rejected")}
                  >
                    Decline
                  </button>
                </div>
                <form className="sampleWorkflowForm" onSubmit={sendQuote}>
                  <label>
                    Quote to customer (KSH)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={quoteAmount}
                      onChange={(event) => setQuoteAmount(event.target.value)}
                    />
                  </label>
                  {requestError && (
                    <p className="liveError" role="alert">
                      {requestError}
                    </p>
                  )}
                  <button className="button buttonDark" type="submit">
                    Send quote
                  </button>
                </form>
              </>
            ) : stage === "accepted" || stage === "quote-accepted" ? (
              <button
                className="button buttonDark"
                type="button"
                onClick={() => setStage("picked-up")}
              >
                Mark cargo picked up
              </button>
            ) : stage === "picked-up" ? (
              <button
                className="button buttonDark"
                type="button"
                onClick={() => setStage("delivered")}
              >
                Mark cargo delivered
              </button>
            ) : stage === "rejected" ? (
              <span className="sampleWorkflowRejected">Request declined</span>
            ) : stage === "quoted" ? (
              <span className="sampleWorkflowWaiting">
                Driver acts after the customer accepts
              </span>
            ) : requestAccepted ? (
              <span className="sampleWorkflowDone">
                {stage === "complete" ? "Trip complete" : "Request accepted"}
              </span>
            ) : (
              <span className="sampleWorkflowWaiting">
                Appears in the driver's request list
              </span>
            )}
          </div>
        </article>

        <article
          className={
            stage === "complete"
              ? "isComplete"
              : stage === "delivered"
                ? "isCurrent"
                : ""
          }
        >
          <span className="sampleWorkflowNumber">04</span>
          <div>
            <p className="sampleWorkflowRole">CUSTOMER</p>
            <h4>Confirm delivery</h4>
            <p>Close the booking after the cargo arrives.</p>
            {stage === "delivered" ? (
              <button
                className="button buttonDark"
                type="button"
                onClick={() => setStage("complete")}
              >
                Confirm receipt
              </button>
            ) : stage === "complete" ? (
              <span className="sampleWorkflowDone">Delivery confirmed</span>
            ) : (
              <span className="sampleWorkflowWaiting">
                Available after the driver delivers the cargo
              </span>
            )}
          </div>
        </article>
      </div>

      {stage !== "draft" && (
        <button
          className="sampleWorkflowReset"
          type="button"
          onClick={resetWalkthrough}
        >
          Start a new shipment
        </button>
      )}
    </section>
  );
}
