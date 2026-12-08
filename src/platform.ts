export const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

if (IS_MOBILE) {
  document.documentElement.dataset.mobile = "true";
}
