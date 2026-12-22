import { createRouter, createWebHistory } from "vue-router";
import IndexView from "../views/index.vue";

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/",
      name: "Index",
      component: IndexView,
      children: [
        {
          path: "",
          name: "Home",
          component: () => import("../views/home.vue"),
        },
        {
          path: "download",
          name: "Download",
          component: () => import("../views/download.vue"),
        },
        {
          path: "contact",
          name: "Contact",
          component: () => import("../views/download.vue"),
        },
        {
          path: "privacy",
          name: "Privacy",
          component: () => import("../views/privacy.vue"),
        },
        {
          path: "terms",
          name: "Terms",
          component: () => import("../views/terms.vue"),
        },
      ],
    },
    {
      path: "/construct3",
      name: "Construct3",
      component: () => import("../views/construct3.vue"),
    },
  ],
  scrollBehavior(to, _from, _savedPosition) {
    if (_savedPosition) return _savedPosition;
    if (to.hash) {
      return {
        el: to.hash,
      };
    }
    return { top: 0 };
  },
});

export default router;
