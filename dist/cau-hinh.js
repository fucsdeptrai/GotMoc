// Điền URL Web app /exec của Apps Script riêng cho Gót Mộc khi triển khai.
window.GOT_MOC_CONFIG = Object.freeze({
  endpoint: "",
  showcaseAssetBase: location.origin === "https://gotmoc.online"
    ? "https://pub-f60cb11157ea4ddb9aa6c913bca3a406.r2.dev/showcase"
    : "",
  campaignStart: "",
  trackVisits: false,
  vercelAnalyticsScript: ""
});
