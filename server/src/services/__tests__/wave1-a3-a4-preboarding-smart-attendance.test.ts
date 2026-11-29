import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  verifyVerhoeffChecksum,
  validateIndianAadhaar,
  validateIndianPan,
  validateIndianIfsc,
  validateIndianUan,
  runSandboxKycAdapter,
  runSandboxBgvOrderAdapter,
  computePreboardingProgress,
} from "../preboarding-verification.service";
import {
  haversineDistanceMeters,
  evaluateBranchGeofence,
  computeDeterministicFaceSignature,
  compareFaceSignatures,
  evaluateSmartPunchRisk,
  computeFieldRouteDistanceKm,
  hashKioskPin,
} from "../smart-attendance-engine.service";

describe("Wave 1 (A3) Pre-boarding & India KYC/BGV Engine", () => {
  it("validates Aadhaar with UIDAI Verhoeff checksum, rejects tampering, and masks to last 4 digits", () => {
    // Derive exact Verhoeff check digit for 11-digit base "23456789123"
    const base = "23456789123";
    let validDigit = -1;
    for (let d = 0; d <= 9; d++) {
      if (verifyVerhoeffChecksum(`${base}${d}`)) {
        validDigit = d;
        break;
      }
    }
    assert.ok(validDigit >= 0, "Should find valid Verhoeff check digit");

    const validAadhaar = `${base}${validDigit}`;
    const ok = validateIndianAadhaar(validAadhaar);
    assert.equal(ok.valid, true);
    assert.equal(ok.masked, `XXXX-XXXX-123${validDigit}`);

    // Mutate single digit -> Verhoeff fails
    const badCheck = validateIndianAadhaar(`${base}${(validDigit + 1) % 10}`);
    assert.equal(badCheck.valid, false);

    // Leading 0 or 1 rejected
    const badPrefix = validateIndianAadhaar("123456789012");
    assert.equal(badPrefix.valid, false);
  });

  it("validates Indian PAN, IFSC, and EPFO UAN formats strictly", () => {
    const pan = validateIndianPan("abcpk1234f");
    assert.equal(pan.valid, true);
    assert.equal(pan.normalized, "ABCPK1234F");
    assert.equal(pan.holderCategory, "Individual");
    assert.equal(validateIndianPan("ABCCK1234F").holderCategory, "Company");
    assert.equal(validateIndianPan("INVALID123").valid, false);

    const ifsc = validateIndianIfsc("hdfc0001234");
    assert.equal(ifsc.valid, true);
    assert.equal(ifsc.bankCode, "HDFC");
    assert.equal(validateIndianIfsc("HDFC1001234").valid, false); // 5th char must be '0'

    assert.equal(validateIndianUan("101234567890").valid, true);
    assert.equal(validateIndianUan("10123").valid, false);
  });

  it("executes sandbox KYC adapters and BGV package orchestration deterministically", () => {
    const panRes = runSandboxKycAdapter({
      checkType: "pan_verify",
      candidateName: "Priya Subramanian",
      payload: { panNumber: "ABCPK1234F" },
    });
    assert.equal(panRes.status, "verified");
    assert.equal(panRes.inputSummary, "ABCPK1234F");

    const bankRes = runSandboxKycAdapter({
      checkType: "bank_penny_drop",
      candidateName: "Priya Subramanian",
      payload: { bankAccount: "50100123456789", bankIfsc: "HDFC0001234", bankName: "HDFC Bank" },
    });
    assert.equal(bankRes.status, "verified");
    assert.equal(bankRes.resultJson.pennyDropAmountInr, 1);

    const bgv = runSandboxBgvOrderAdapter({
      candidateName: "Priya Subramanian",
      currentCompany: "Apex Precision Ltd",
      vendor: "springverify_sandbox",
    });
    assert.equal(bgv.vendor, "springverify_sandbox");
    assert.equal(bgv.checks.length, 4);
    assert.ok(bgv.orderRef.startsWith("BGV-"));
  });

  it("computes pre-boarding Day-1 readiness progress & blockers accurately", () => {
    const incomplete = computePreboardingProgress({
      personalDetailsJson: {},
      documents: [{ isMandatory: true, status: "pending" }],
      checks: [],
      esignStatus: "pending",
    });
    assert.equal(incomplete.progressPct, 0);
    assert.equal(incomplete.readyToJoin, false);
    assert.equal(incomplete.blockers.length, 4);

    const complete = computePreboardingProgress({
      personalDetailsJson: {
        dateOfBirth: "1996-05-12",
        presentAddress: "Coimbatore, TN",
        emergencyContactPhone: "9876543210",
      },
      documents: [
        { isMandatory: true, status: "verified" },
        { isMandatory: true, status: "uploaded" },
      ],
      checks: [
        { checkType: "pan_verify", status: "verified" },
        { checkType: "aadhaar_ekyc", status: "verified" },
        { checkType: "bank_penny_drop", status: "verified" },
      ],
      esignStatus: "sandbox_signed",
    });
    assert.equal(complete.progressPct, 100);
    assert.equal(complete.readyToJoin, true);
    assert.equal(complete.blockers.length, 0);
  });
});

describe("Wave 1 (A4) Smart Attendance, Face Match, Geofence & Field Force Engine", () => {
  it("evaluates Haversine branch geofence perimeters accurately", () => {
    // Same plant location -> 0m inside 300m perimeter
    const inside = evaluateBranchGeofence({
      punchLat: 11.0168,
      punchLng: 76.9558,
      branchLat: 11.0168,
      branchLng: 76.9558,
      radiusMeters: 300,
    });
    assert.equal(inside.geofenceStatus, "inside");
    assert.equal(inside.isWithinPerimeter, true);
    assert.equal(inside.distanceMeters, 0);

    // ~1.1km away -> outside 300m perimeter
    const outside = evaluateBranchGeofence({
      punchLat: 11.0268,
      punchLng: 76.9558,
      branchLat: 11.0168,
      branchLng: 76.9558,
      radiusMeters: 300,
    });
    assert.equal(outside.geofenceStatus, "outside");
    assert.equal(outside.isWithinPerimeter, false);
    assert.ok((outside.distanceMeters || 0) > 1000);

    // Field Force mode exempts branch perimeter
    const field = evaluateBranchGeofence({
      punchLat: 13.0827,
      punchLng: 80.2707,
      branchLat: 11.0168,
      branchLng: 76.9558,
      radiusMeters: 300,
      captureMode: "field_gps",
    });
    assert.equal(field.geofenceStatus, "field_exempt");
    assert.equal(field.isWithinPerimeter, true);
  });

  it("matches baseline selfie signatures and flags spoof/mismatch punches cleanly", () => {
    const enrolledUrl = "face-baseline:emp-01|enrolled";
    const enrolledSig = computeDeterministicFaceSignature(enrolledUrl);

    const exact = compareFaceSignatures({
      enrolledSignature: enrolledSig,
      enrolledPhotoUrl: enrolledUrl,
      liveSelfieUrl: enrolledUrl,
    });
    assert.equal(exact.faceMatchStatus, "matched");
    assert.equal(exact.faceMatchScore, 98.4);

    const sameEmp = compareFaceSignatures({
      enrolledSignature: enrolledSig,
      enrolledPhotoUrl: enrolledUrl,
      liveSelfieUrl: "face-baseline:emp-01|live",
    });
    assert.equal(sameEmp.faceMatchStatus, "matched");
    assert.ok(sameEmp.faceMatchScore >= 90);

    const mismatch = compareFaceSignatures({
      enrolledSignature: enrolledSig,
      enrolledPhotoUrl: enrolledUrl,
      liveSelfieUrl: "mismatch:other-person",
    });
    assert.equal(mismatch.faceMatchStatus, "mismatch");
    assert.ok(mismatch.faceMatchScore < 60);

    const risk = evaluateSmartPunchRisk({
      geofenceStatus: "outside",
      distanceMeters: 1250,
      allowedRadiusMeters: 300,
      faceMatchStatus: mismatch.faceMatchStatus,
      faceMatchScore: mismatch.faceMatchScore,
      livenessPassed: true,
    });
    assert.equal(risk.verificationStatus, "flagged");
    assert.equal(risk.flagReasons.length, 2);
  });

  it("computes multi-waypoint field route distance and deterministic kiosk PIN hashes", () => {
    // ~11.1 km north
    const distKm = computeFieldRouteDistanceKm([
      { lat: 11.0, lng: 76.95 },
      { lat: 11.1, lng: 76.95 },
    ]);
    assert.ok(distKm > 10.5 && distKm < 11.5);
    assert.ok(haversineDistanceMeters(11.0, 76.95, 11.1, 76.95) > 10500);

    assert.equal(hashKioskPin("4321"), hashKioskPin("4321"));
    assert.notEqual(hashKioskPin("4321"), hashKioskPin("9999"));
  });
});
