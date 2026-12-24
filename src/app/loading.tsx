/** Shows the moment a tab is tapped, while the page's data is on its way. */
export default function Loading() {
  return (
    <div className="loading-page" aria-label="Loading" role="status">
      <i className="loading-title" />
      <i className="card" />
      <i className="card" />
      <i className="card" />
    </div>
  );
}
