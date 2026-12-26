import { describe, expect, it, vi } from "vitest";
import { AuthService } from "./auth.service.js";

describe("AuthService profile photo", () => {
  it("persists the profile photo for the authenticated account", async () => {
    const profilePhotoUrl = "https://images.example.test/profile.jpg";
    const user = { update: vi.fn().mockResolvedValue({ profilePhotoUrl }) };
    const config = { get: vi.fn((key: string) => `${key}-test-secret`) };
    const service = new AuthService(
      { user } as never,
      {} as never,
      {} as never,
      config as never,
      {} as never
    );

    await expect(service.updateProfilePhoto("account-1", profilePhotoUrl)).resolves.toEqual({
      profilePhotoUrl,
    });
    expect(user.update).toHaveBeenCalledWith({
      where: { id: "account-1" },
      data: { profilePhotoUrl },
      select: { profilePhotoUrl: true },
    });
  });
});
