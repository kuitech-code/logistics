
export function CargoOwnerDashboardPreview() {
  return (
    <section className="cargoDashboard pageWidth">
      <div className="cargoDashboardIntro">
        <div>
          <p className="eyebrow">THE CARGO OWNER WORKSPACE</p>
          <h2>Find transport. Follow every delivery.</h2>
          <p>
            Discover available routes, compare transport options and keep
            shipment information organised in one place.
          </p>
        </div>

        <a className="button buttonDark" href="#cargo-owners">
          Explore transport <span aria-hidden="true">↗</span>
        </a>
      </div>

      <div className="cargoDashboardFrame">
        <div className="cargoDashboardTop">
          <div>
            <span className="cargoDashboardMark">L</span>
            <strong>Cargo owner workspace</strong>
          </div>
          <span className="cargoDashboardDemo">ILLUSTRATIVE PREVIEW</span>
        </div>

        <div className="cargoDashboardBody">
          <aside className="cargoDashboardSidebar">
            <p>MY WORKSPACE</p>
            <span className="cargoSidebarItem active">Overview</span>
            <span className="cargoSidebarItem">Find transport</span>
            <span className="cargoSidebarItem">My shipments</span>
            <span className="cargoSidebarItem">Quote requests</span>
            <span className="cargoSidebarItem">Delivery history</span>
          </aside>

          <div className="cargoDashboardMain">
            <div className="cargoWelcome">
              <div>
                <p>YOUR SHIPPING OVERVIEW</p>
                <h3>Welcome to your cargo workspace</h3>
              </div>
              <span>SAMPLE ACCOUNT</span>
            </div>

            <div className="cargoStats">
              <article>
                <span>ACTIVE SHIPMENTS</span>
                <strong>03</strong>
                <small>Currently in progress</small>
              </article>

              <article>
                <span>QUOTE REQUESTS</span>
                <strong>05</strong>
                <small>Awaiting responses</small>
              </article>

              <article>
                <span>COMPLETED DELIVERIES</span>
                <strong>12</strong>
                <small>Shipment history</small>
              </article>
            </div>

            <div className="cargoSearchPanel">
              <div className="cargoPanelHeading">
                <div>
                  <span>FIND AVAILABLE TRANSPORT</span>
                  <h4>Where does your cargo need to go?</h4>
                </div>
                <span className="cargoSearchIcon">⌕</span>
              </div>

              <div className="cargoSearchFields">
                <label>
                  Pickup location
                  <strong>Nairobi</strong>
                </label>

                <span className="cargoSearchArrow">→</span>

                <label>
                  Destination
                  <strong>Mombasa</strong>
                </label>

                <div className="cargoSearchButton">
                  Explore routes ↗
                </div>
              </div>

              <p>
                Search by route first. Add cargo details when requesting a
                quote or booking.
              </p>
            </div>

            <div className="cargoShipmentsPanel">
              <div className="cargoPanelHeading">
                <h4>Recent shipments</h4>
                <span>DEMO DATA</span>
              </div>

              <div className="cargoShipmentRow">
                <div>
                  <strong>Electronics shipment</strong>
                  <small>Nairobi → Mombasa</small>
                </div>
                <span className="cargoShipmentStatus moving">
                  In transit
                </span>
              </div>

              <div className="cargoShipmentRow">
                <div>
                  <strong>Construction materials</strong>
                  <small>Nakuru → Nairobi</small>
                </div>
                <span className="cargoShipmentStatus pending">
                  Awaiting collection
                </span>
              </div>

              <div className="cargoShipmentRow">
                <div>
                  <strong>Agricultural produce</strong>
                  <small>Eldoret → Nairobi</small>
                </div>
                <span className="cargoShipmentStatus delivered">
                  Delivered
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
