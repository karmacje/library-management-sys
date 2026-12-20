import { test, expect } from "@playwright/test";

test("mobile dark presentation keeps navigation and staging keyboard accessible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(17, 27, 22)");
  const menu = page.getByRole("button", { name: "Toggle navigation" });
  await menu.focus();
  await page.keyboard.press("Enter");
  const scan = page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Scan books", exact: true });
  await scan.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Scan books." })).toBeVisible();
  const load = page.getByRole("button", { name: "Load exception demo" });
  await load.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("5 covers processed · 1 saved · 4 Needs Attention", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Dismiss notification" }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/mobile-dark-scan.png", fullPage: true });
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(246, 248, 246)");
});

test("camera denial offers an upload recovery and keyboard closure", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Denied", "NotAllowedError"); };
  });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Scan books", exact: true }).click();
  await page.getByRole("button", { name: "Open camera" }).click();
  await expect(page.getByRole("alert")).toContainText("upload images instead");
  await expect(page.getByRole("button", { name: "Capture cover", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Upload covers" })).toBeVisible();
});

test("closing during camera permission resolution releases the late stream", async ({ page }) => {
  await page.addInitScript(() => {
    const cameraWindow = window as typeof window & { grantTestCamera: () => void; lateCamera?: MediaStream };
    navigator.mediaDevices.getUserMedia = () => new Promise<MediaStream>((resolve) => {
      cameraWindow.grantTestCamera = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 640; canvas.height = 480;
        cameraWindow.lateCamera = canvas.captureStream(10);
        resolve(cameraWindow.lateCamera);
      };
    });
  });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Scan books", exact: true }).click();
  await page.getByRole("button", { name: "Open camera" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.evaluate(() => (window as typeof window & { grantTestCamera: () => void }).grantTestCamera());
  await expect.poll(() => page.evaluate(() =>
    (window as typeof window & { lateCamera: MediaStream }).lateCamera.getTracks().every((track) => track.readyState === "ended"),
  )).toBe(true);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("0 waiting", { exact: true })).toBeVisible();
});

test("camera retake replaces one exception and a double capture stages only one replacement", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 600; canvas.height = 900;
      const stream = canvas.captureStream(10);
      const context = canvas.getContext("2d")!;
      context.fillStyle = "white"; context.fillRect(0, 0, 600, 900);
      context.fillStyle = "black"; context.font = "48px sans-serif"; context.fillText("Camera Retake", 30, 150);
      return stream;
    };
  });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("button", { name: "Scan books", exact: true }).click();
  await page.getByRole("button", { name: "Load exception demo" }).click();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("Batch complete. Successful records are in your library.")).toBeVisible();
  await nav.getByRole("button", { name: /^Needs Attention/ }).click();
  await page.getByRole("article", { name: "Unreadable cover" }).getByRole("button", { name: "Retake cover" }).click();
  await expect(page.getByRole("button", { name: "Capture cover", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Capture cover", exact: true }).dblclick();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("article", { name: "Unreadable cover" })).toHaveCount(0);
  await expect(page.getByRole("article", { name: "Café Astronomy" })).toBeVisible();
  await nav.getByRole("button", { name: /^Scan books/ }).click();
  await expect(page.getByText("1 waiting", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start Processing" }).click();
  await expect(page.getByText("5 covers processed · 2 saved · 3 Needs Attention", { exact: true })).toBeVisible();
});

test("portrait uploads preserve aspect ratio and queued deletion releases image input", async ({ page }) => {
  await page.goto("/");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 600; canvas.height = 1800;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white"; context.fillRect(0, 0, 600, 1800);
    context.fillStyle = "black"; context.font = "50px sans-serif"; context.fillText("Portrait", 20, 100);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Scan books", exact: true }).click();
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload covers", exact: true }).click();
  await (await chooserPromise).setFiles({ name: "Portrait.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  const image = page.getByAltText("Cover 1: Portrait.png");
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => [element.naturalWidth, element.naturalHeight])).toEqual([427, 1280]);
  const url = await image.getAttribute("src");
  expect(await page.evaluate(async (source) => (await (await fetch(source!)).blob()).type, url)).toBe("image/jpeg");
  await page.getByRole("button", { name: "Remove cover 1", exact: true }).click();
  await expect(image).toHaveCount(0);
  expect(await page.evaluate(async (source) => { try { await fetch(source!); return true; } catch { return false; } }, url)).toBe(false);
});

test("closing the camera during image preparation cancels the pending staged frame", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 480;
      const stream = canvas.captureStream(10);
      canvas.getContext("2d")!.fillRect(0, 0, 640, 480);
      return stream;
    };
    const decoder = window.createImageBitmap;
    Object.defineProperty(window, "createImageBitmap", { value: async (source: ImageBitmapSource) => {
      const bitmap = await decoder(source);
      await new Promise<void>((resolve) => {
        (window as typeof window & { finishImagePreparation: () => void }).finishImagePreparation = resolve;
      });
      return bitmap;
    }});
  });
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Scan books", exact: true }).click();
  await page.getByRole("button", { name: "Open camera" }).click();
  await expect(page.getByRole("button", { name: "Capture cover", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Capture cover", exact: true }).click();
  await expect(page.getByRole("status", { name: "Image preparation" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => typeof (window as typeof window & { finishImagePreparation?: () => void }).finishImagePreparation)).toBe("function");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.evaluate(() => (window as typeof window & { finishImagePreparation: () => void }).finishImagePreparation());
  await expect(page.getByRole("status", { name: "Image preparation" })).toHaveCount(0);
  await expect(page.getByText("0 waiting", { exact: true })).toBeVisible();
});
