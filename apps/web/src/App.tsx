import "./App.css";
import { CargoOwnerPreview } from "./CargoOwnerPreview";
import { DriverBookingDashboard } from "./DriverBookingDashboard";
import { LiveTripMarketplace } from "./LiveTripMarketplace";
import { OwnerTripDashboard } from "./OwnerTripDashboard";
import { SampleWorkflowDemo } from "./SampleWorkflowDemo";

const steps = [
  {
    number: "01",
    title: "Publish a trip",
    description:
      "Transporters share a route, vehicle, schedule, and the cargo capacity they can offer.",
  },
  {
    number: "02",
    title: "Find the right route",
    description:
      "Cargo owners discover trips that fit their pickup, destination, timing, and load.",
  },
  {
    number: "03",
    title: "Move with confidence",
    description:
      "Keep the booking, trip updates, and delivery details together from collection to handover.",
  },
];

const audiences = [
  "Independent truck owners",
  "Transport companies",
  "Drivers and dispatchers",
  "People and businesses shipping goods",
];

export default function App() {
  return (
    <div className="site" id="top">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Logistics home">
          <span className="brandMark" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>Logistics</span>
        </a>
        <nav className="navigation" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#transporters">For transporters</a>
          <a href="#cargo-owners">For cargo owners</a>
          {import.meta.env.DEV && <a href="#local-marketplace">Marketplace</a>}
        </nav>
        <a className="navAction" href="#preview">
          Platform overview <span aria-hidden="true">↗</span>
        </a>
      </header>

      <main>
        <section className="hero pageWidth" aria-labelledby="hero-title">
          <div className="heroCopy">
            <p className="eyebrow">
              <span className="eyebrowDot" aria-hidden="true" />A smarter way to
              move goods in Kenya
            </p>
            <h1 id="hero-title">
              Make every
              <br />
              trip <span>count.</span>
            </h1>
            <p className="heroLead">
              Connecting cargo owners with transporters who have room to move
              more. Better use of every journey, from the first mile to the
              return trip.
            </p>
            <div className="heroActions">
              <a className="button buttonDark" href="#how-it-works">
                Explore the idea <span aria-hidden="true">↗</span>
              </a>
              <a className="textLink" href="#transporters">
                I have a vehicle <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="heroNote">
              <span className="noteIcon" aria-hidden="true">
                K
              </span>
              <span>
                Designed for Kenyan routes. Built to grow across East Africa.
              </span>
            </div>
          </div>

          <div
            className="heroVisual"
            aria-label="Transport route from Nyahururu through Nakuru to Nairobi"
          >
            <div className="visualTopline">
              <span className="liveIndicator">
                <span aria-hidden="true" />
                THE OPPORTUNITY
              </span>
              <span className="visualCode">KE / 001</span>
            </div>
            <div className="routeCard">
              <div className="routeHeading">
                <span className="routeLabel">A JOURNEY CAN DO MORE</span>
                <span className="routeArrow" aria-hidden="true">
                  ↗
                </span>
              </div>
              <div className="routeMap" aria-hidden="true">
                <div className="routeTrack">
                  <span className="trackLine" />
                  <span className="trackNode nodeStart" />
                  <span className="trackNode nodeMiddle" />
                  <span className="trackNode nodeEnd" />
                </div>
                <span className="mapLabel mapLabelTop">NAKURU</span>
                <span className="mapLabel mapLabelBottom">
                  RIFT VALLEY → CENTRAL
                </span>
              </div>
              <div className="routeStops">
                <div className="routeStop">
                  <span className="stopDot startDot" />
                  <span className="stopName">Nyahururu</span>
                  <span className="stopType">ORIGIN</span>
                </div>
                <div className="routeStop">
                  <span className="stopDot middleDot" />
                  <span className="stopName">Nakuru</span>
                  <span className="stopType">ON THE WAY</span>
                </div>
                <div className="routeStop">
                  <span className="stopDot endDot" />
                  <span className="stopName">Nairobi</span>
                  <span className="stopType">DESTINATION</span>
                </div>
              </div>
              <div className="routeFooter">
                <div>
                  <span className="routeFooterLabel">ONE TRIP</span>
                  <strong>More ways to carry</strong>
                </div>
                <span className="routeFooterIcon" aria-hidden="true">
                  ↗
                </span>
              </div>
            </div>
            <p className="illustrationNote">
              Turn every trip into an opportunity.
            </p>
            <div className="visualAccent" aria-hidden="true">
              <span>SPACE</span>
              <span>IN</span>
              <span>MOTION</span>
            </div>
          </div>
        </section>

        {import.meta.env.DEV && (
          <section
            className="liveMarketplaceSection pageWidth"
            id="local-marketplace"
            aria-labelledby="local-marketplace-title"
          >
            <div className="liveMarketplaceIntro">
              <p className="eyebrow">Transport and booking workspace</p>
              <h2 id="local-marketplace-title">
                Publish trips, request cargo space, and confirm the load.
              </h2>
              <p>
                Manage routes, bookings, and delivery through coordinated owner,
                customer, and driver workspaces.
              </p>
            </div>
            <div className="ownerPortalIntro">
              <p className="eyebrow">For truck owners</p>
              <p>
                Set up your organization, truck, and driver, then publish the
                route, departure, and cargo capacity.
              </p>
            </div>
            <OwnerTripDashboard />
            <LiveTripMarketplace />
            <div className="driverPortalIntro">
              <p className="eyebrow">For assigned drivers</p>
              <p>
                Review cargo requests for your published trips and accept or
                reject them. Truck owners who drive can use the same portal.
              </p>
            </div>
            <DriverBookingDashboard />
          </section>
        )}

        <section className="audienceBand" aria-label="Who the platform serves">
          <div className="pageWidth audienceInner">
            <p>ONE NETWORK, BUILT FOR</p>
            <ul>
              {audiences.map((audience) => (
                <li key={audience}>{audience}</li>
              ))}
            </ul>
          </div>
        </section>

        <section
          className="howSection pageWidth"
          id="how-it-works"
          aria-labelledby="how-title"
        >
          <div className="sectionIntro">
            <p className="eyebrow">A simpler way to coordinate</p>
            <h2 id="how-title">
              From spare capacity
              <br />
              to a smoother delivery.
            </h2>
            <p>
              The marketplace brings the people, trip details, and cargo plans
              together in one clear journey.
            </p>
          </div>
          <div className="stepsGrid">
            {steps.map((step) => (
              <article className="stepCard" key={step.number}>
                <span className="stepNumber">{step.number}</span>
                <span className="stepRule" aria-hidden="true" />
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="splitSection pageWidth"
          id="transporters"
          aria-labelledby="transporter-title"
        >
          <div className="splitVisual" aria-hidden="true">
            <div className="capacityPanel">
              <span className="capacityKicker">THE RETURN JOURNEY</span>
              <div className="capacityGraphic">
                <span className="capacityLine" />
                <span className="capacityPoint pointOne" />
                <span className="capacityPoint pointTwo" />
                <span className="capacityPoint pointThree" />
                <span className="capacityPoint pointFour" />
              </div>
              <div className="capacityLegend">
                <span>
                  <i className="legendFilled" /> Planned cargo
                </span>
                <span>
                  <i className="legendOpen" /> Room to offer
                </span>
              </div>
              <p>Every leg has potential.</p>
            </div>
            <span className="splitStamp">ROUTE / REIMAGINED</span>
          </div>
          <div className="splitCopy">
            <p className="eyebrow">For the people moving Kenya</p>
            <h2 id="transporter-title">
              Your next opportunity might be on the way back.
            </h2>
            <p>
              Publish the trips you already make and offer available cargo space
              along your route. Help turn unfilled capacity into new business.
            </p>
            <a className="textLink" href="#preview">
              See the platform direction <span aria-hidden="true">→</span>
            </a>
          </div>
        </section>

        <section
          className="cargoSection pageWidth"
          id="cargo-owners"
          aria-labelledby="cargo-title"
        >
          <div className="cargoSectionIntro">
            <div>
              <p className="eyebrow">
                For people and businesses with goods to move
              </p>
              <h2 id="cargo-title">
                A clearer way to find the right ride for your cargo.
              </h2>
            </div>
            <p>
              Explore routes and follow the shipment journey from trip
              publication through delivery confirmation.
            </p>
          </div>
          <CargoOwnerPreview />
          <SampleWorkflowDemo />
        </section>

        <section className="previewSection pageWidth" id="preview">
          <div className="previewPanel">
            <div className="previewMark" aria-hidden="true">
              <span />
              <span />
            </div>
            <p className="eyebrow">Logistics marketplace</p>
            <h2>Every shipment, connected from route to delivery.</h2>
            <p>
              Bring transporters, drivers, and cargo owners together around
              clear routes, considered quotes, and shipment updates — from
              planning through delivery.
            </p>
            <div className="previewStatus">
              <span className="statusDot" />
              BUILT FOR KENYAN ROUTES
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="pageWidth footerInner">
          <a className="brand footerBrand" href="#top">
            <span className="brandMark" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>Logistics</span>
          </a>
          <p>More room for possibility on every road.</p>
          <span className="footerLocation">KENYA · EAST AFRICA</span>
        </div>
      </footer>
    </div>
  );
}
