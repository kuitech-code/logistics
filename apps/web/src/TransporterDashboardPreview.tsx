
export function TransporterDashboardPreview() {
  return (
    <section className="transporterDashboard pageWidth">
      <div className="transporterDashboardIntro">
        <div>
          <p className="eyebrow">THE TRANSPORTER WORKSPACE</p>
          <h2>Your fleet. Your routes. More opportunities.</h2>
          <p>
            A central workspace to organise your vehicles, publish journeys,
            manage available capacity and keep track of cargo requests.
          </p>
        </div>

        <a className="button buttonDark" href="#contact">
          Join the network <span aria-hidden="true">↗</span>
        </a>
      </div>

      <div className="transporterDashboardFrame">
        <div className="transporterDashboardTop">
          <div>
            <span className="dashboardBrandMark">L</span>
            <strong>Transporter workspace</strong>
          </div>
          <span className="dashboardDemoLabel">ILLUSTRATIVE PREVIEW</span>
        </div>

        <div className="transporterDashboardBody">
          <aside className="transporterSidebar">
            <p>WORKSPACE</p>
            <span className="sidebarItem active">Overview</span>
            <span className="sidebarItem">My vehicles</span>
            <span className="sidebarItem">Drivers</span>
            <span className="sidebarItem">Published trips</span>
            <span className="sidebarItem">Cargo requests</span>
          </aside>

          <div className="transporterMain">
            <div className="transporterWelcome">
              <div>
                <p>GOOD MORNING</p>
                <h3>Your transport overview</h3>
              </div>
              <span className="sampleAccount">SAMPLE ACCOUNT</span>
            </div>

            <div className="transporterStats">
              <article>
                <span>REGISTERED VEHICLES</span>
                <strong>04</strong>
                <small>Fleet overview</small>
              </article>

              <article>
                <span>ACTIVE TRIPS</span>
                <strong>03</strong>
                <small>Published journeys</small>
              </article>

              <article>
                <span>CARGO REQUESTS</span>
                <strong>08</strong>
                <small>Awaiting review</small>
              </article>
            </div>

            <div className="transporterContentGrid">
              <div className="transporterTrips">
                <div className="dashboardSectionHeading">
                  <h4>Recent trips</h4>
                  <span>DEMO DATA</span>
                </div>

                <div className="transporterTripRow">
                  <div>
                    <strong>Nairobi → Mombasa</strong>
                    <small>Heavy commercial truck · 8,000 kg</small>
                  </div>
                  <span className="tripStatus">Published</span>
                </div>

                <div className="transporterTripRow">
                  <div>
                    <strong>Nakuru → Nairobi</strong>
                    <small>Medium cargo truck · 3,500 kg</small>
                  </div>
                  <span className="tripStatus">Published</span>
                </div>

                <div className="transporterTripRow">
                  <div>
                    <strong>Mombasa → Nairobi</strong>
                    <small>Curtain-side truck · 6,000 kg</small>
                  </div>
                  <span className="tripStatus">Return trip</span>
                </div>
              </div>

              <div className="transporterQuickActions">
                <h4>Quick actions</h4>
                <div>＋ Publish a trip</div>
                <div>＋ Add a vehicle</div>
                <div>＋ Register a driver</div>
                <p>
                  Keep your fleet and journeys organised from one workspace.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
