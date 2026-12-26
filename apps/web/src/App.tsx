import "./App.css";
import { CargoOwnerPreview } from "./CargoOwnerPreview";
import { DriverBookingDashboard } from "./DriverBookingDashboard";
import { LiveTripMarketplace } from "./LiveTripMarketplace";
import { OwnerTripDashboard } from "./OwnerTripDashboard";
import { SampleWorkflowDemo } from "./SampleWorkflowDemo";
import { PublicTripMarketplace } from "./PublicTripMarketplace";
import { TransporterDashboardPreview } from "./TransporterDashboardPreview";
import { CargoOwnerDashboardPreview } from "./CargoOwnerDashboardPreview";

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
          <a href="#top">Home</a>
          <a href="#cargo-owners">Explore trips</a>
          <a href="#how-it-works">The journey</a>
          <a href="#about">About us</a>
          <a href="#contact">Contact</a>
        </nav>

        <a className="navAction" href="#transporters">
          Join the network <span aria-hidden="true">↗</span>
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

          <div className="heroVisual heroPhotoVisual">
            <img
              className="heroTruckImage"
              src="/logistics/truck-highway.jpg"
              alt="Cargo truck travelling along a highway"
            />

            <div className="heroImageOverlay" />

            <div className="heroPhotoTopline">
              <span>THE JOURNEY MATTERS</span>
              <span>KE / 001</span>
            </div>

            <div className="heroPhotoCaption">
              <span className="heroPhotoEyebrow">MORE THAN A JOURNEY</span>
              <h2>There's room for more.</h2>
              <p>Connecting available capacity with cargo that needs to move.</p>
            </div>

            <div className="floatingRouteCard">
              <div className="floatingRouteHeader">
                <span>ROUTE OPPORTUNITY</span>
                <span className="routeAvailable">DEMO ROUTE</span>
              </div>

              <div className="floatingRouteStops">
                <div>
                  <span className="floatingStopDot" />
                  <strong>Nyahururu</strong>
                  <small>ORIGIN</small>
                </div>

                <div>
                  <span className="floatingStopDot middle" />
                  <strong>Nakuru</strong>
                  <small>ON THE WAY</small>
                </div>

                <div>
                  <span className="floatingStopDot end" />
                  <strong>Nairobi</strong>
                  <small>DESTINATION</small>
                </div>
              </div>

              <div className="floatingRouteFooter">
                One journey. More opportunities.
                <span>↗</span>
              </div>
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

        <PublicTripMarketplace />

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
        <TransporterDashboardPreview />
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
         <CargoOwnerDashboardPreview />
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
                <section className="aboutSection pageWidth" id="about">
          <div className="aboutContent">
            <p className="eyebrow">ABOUT THE PLATFORM</p>
            <h2>
              Logistics should connect opportunity, not create more obstacles.
            </h2>
            <p>
              We are building a platform designed to bring cargo owners and
              transport providers closer together. By making available
              transport capacity easier to discover, we want to help businesses
              move goods more efficiently and help transporters make better use
              of the journeys they already take.
            </p>
            <p>
              Our starting point is Kenya, with a vision to connect more routes
              and opportunities across East Africa.
            </p>
          </div>
          <div className="aboutHighlight">
            <span className="aboutHighlightNumber">01</span>
            <h3>One connected network.</h3>
            <p>
              Better visibility of trips, available space, cargo requests and
              the journey from collection to delivery.
            </p>
          </div>
        </section>
        <section className="contactSection" id="contact">
          <div className="pageWidth contactInner">
            <p className="eyebrow">BE PART OF THE JOURNEY</p>
            <h2>Every better journey starts with a connection.</h2>
            <p>
              Whether you move goods or need goods moved, there is a place for
              you in the network we are building.
            </p>
            <div className="contactActions">
              <a className="button buttonDark" href="#transporters">
                I provide transport <span aria-hidden="true">↗</span>
              </a>
              <a className="button buttonOutline" href="#cargo-owners">
                I have cargo to move <span aria-hidden="true">↗</span>
              </a>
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
