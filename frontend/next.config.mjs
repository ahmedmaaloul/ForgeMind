const api = process.env.API_ORIGIN || "http://127.0.0.1:8000";
export default {
  devIndicators: false,
  async rewrites() {
    return ["/api/:path*", "/health"].map((source) => ({
      source,
      destination: api + source,
    }));
  },
};
