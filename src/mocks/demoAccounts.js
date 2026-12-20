export const demoLogins = {
  customer: { name: "Leila Haddad", email: "customer@thegoodfit.demo" },
  helper: { name: "Sulaiman Hawwa", email: "sulaiman.hawwa@thegoodfit.demo" },
  senior: { name: "Mahmoud A.G.", email: "mahmoud.ag@thegoodfit.demo" },
};
export const staffUpdates = [
  { id: "a2", previous: "helper@thegoodfit.demo", ...demoLogins.helper },
  { id: "a3", previous: "senior@thegoodfit.demo", ...demoLogins.senior },
];
