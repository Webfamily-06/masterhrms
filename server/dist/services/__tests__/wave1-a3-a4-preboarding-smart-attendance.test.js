"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const preboarding_verification_service_1 = require("../preboarding-verification.service");
const smart_attendance_engine_service_1 = require("../smart-attendance-engine.service");
(0, node_test_1.describe)("Wave 1 (A3) Pre-boarding & India KYC/BGV Engine", () => {
    (0, node_test_1.it)("validates Aadhaar with UIDAI Verhoeff checksum, rejects tampering, and masks to last 4 digits", () => {
        // Derive exact Verhoeff check digit for 11-digit base "23456789123"
        const base = "23456789123";
        let validDigit = -1;
        for (let d = 0; d <= 9; d++) {
            if ((0, preboarding_verification_service_1.verifyVerhoeffChecksum)(`${base}${d}`)) {
                validDigit = d;
                break;
            }
        }
        strict_1.default.ok(validDigit >= 0, "Should find valid Verhoeff check digit");
        const validAadhaar = `${base}${validDigit}`;
        const ok = (0, preboarding_verification_service_1.validateIndianAadhaar)(validAadhaar);
        strict_1.default.equal(ok.valid, true);
        strict_1.default.equal(ok.masked, `XXXX-XXXX-123${validDigit}`);
        // Mutate single digit -> Verhoeff fails
        const badCheck = (0, preboarding_verification_service_1.validateIndianAadhaar)(`${base}${(validDigit + 1) % 10}`);
        strict_1.default.equal(badCheck.valid, false);
        // Leading 0 or 1 rejected
        const badPrefix = (0, preboarding_verification_service_1.validateIndianAadhaar)("123456789012");
        strict_1.default.equal(badPrefix.valid, false);
    });
    (0, node_test_1.it)("validates Indian PAN, IFSC, and EPFO UAN formats strictly", () => {
        const pan = (0, preboarding_verification_service_1.validateIndianPan)("abcpk1234f");
        strict_1.default.equal(pan.valid, true);
        strict_1.default.equal(pan.normalized, "ABCPK1234F");
        strict_1.default.equal(pan.holderCategory, "Individual");
        strict_1.default.equal((0, preboarding_verification_service_1.validateIndianPan)("ABCCK1234F").holderCategory, "Company");
        strict_1.default.equal((0, preboarding_verification_service_1.validateIndianPan)("INVALID123").valid, false);
        const ifsc = (0, preboarding_verification_service_1.validateIndianIfsc)("hdfc0001234");
        strict_1.default.equal(ifsc.valid, true);
        strict_1.default.equal(ifsc.bankCode, "HDFC");
        strict_1.default.equal((0, preboarding_verification_service_1.validateIndianIfsc)("HDFC1001234").valid, false); // 5th char must be '0'
        strict_1.default.equal((0, preboarding_verification_service_1.validateIndianUan)("101234567890").valid, true);
        strict_1.default.equal((0, preboarding_verification_service_1.validateIndianUan)("10123").valid, false);
    });
    (0, node_test_1.it)("executes sandbox KYC adapters and BGV package orchestration deterministically", () => {
        const panRes = (0, preboarding_verification_service_1.runSandboxKycAdapter)({
            checkType: "pan_verify",
            candidateName: "Priya Subramanian",
            payload: { panNumber: "ABCPK1234F" },
        });
        strict_1.default.equal(panRes.status, "verified");
        strict_1.default.equal(panRes.inputSummary, "ABCPK1234F");
        const bankRes = (0, preboarding_verification_service_1.runSandboxKycAdapter)({
            checkType: "bank_penny_drop",
            candidateName: "Priya Subramanian",
            payload: { bankAccount: "50100123456789", bankIfsc: "HDFC0001234", bankName: "HDFC Bank" },
        });
        strict_1.default.equal(bankRes.status, "verified");
        strict_1.default.equal(bankRes.resultJson.pennyDropAmountInr, 1);
        const bgv = (0, preboarding_verification_service_1.runSandboxBgvOrderAdapter)({
            candidateName: "Priya Subramanian",
            currentCompany: "Apex Precision Ltd",
            vendor: "springverify_sandbox",
        });
        strict_1.default.equal(bgv.vendor, "springverify_sandbox");
        strict_1.default.equal(bgv.checks.length, 4);
        strict_1.default.ok(bgv.orderRef.startsWith("BGV-"));
    });
    (0, node_test_1.it)("computes pre-boarding Day-1 readiness progress & blockers accurately", () => {
        const incomplete = (0, preboarding_verification_service_1.computePreboardingProgress)({
            personalDetailsJson: {},
            documents: [{ isMandatory: true, status: "pending" }],
            checks: [],
            esignStatus: "pending",
        });
        strict_1.default.equal(incomplete.progressPct, 0);
        strict_1.default.equal(incomplete.readyToJoin, false);
        strict_1.default.equal(incomplete.blockers.length, 4);
        const complete = (0, preboarding_verification_service_1.computePreboardingProgress)({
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
        strict_1.default.equal(complete.progressPct, 100);
        strict_1.default.equal(complete.readyToJoin, true);
        strict_1.default.equal(complete.blockers.length, 0);
    });
});
(0, node_test_1.describe)("Wave 1 (A4) Smart Attendance, Face Match, Geofence & Field Force Engine", () => {
    (0, node_test_1.it)("evaluates Haversine branch geofence perimeters accurately", () => {
        // Same plant location -> 0m inside 300m perimeter
        const inside = (0, smart_attendance_engine_service_1.evaluateBranchGeofence)({
            punchLat: 11.0168,
            punchLng: 76.9558,
            branchLat: 11.0168,
            branchLng: 76.9558,
            radiusMeters: 300,
        });
        strict_1.default.equal(inside.geofenceStatus, "inside");
        strict_1.default.equal(inside.isWithinPerimeter, true);
        strict_1.default.equal(inside.distanceMeters, 0);
        // ~1.1km away -> outside 300m perimeter
        const outside = (0, smart_attendance_engine_service_1.evaluateBranchGeofence)({
            punchLat: 11.0268,
            punchLng: 76.9558,
            branchLat: 11.0168,
            branchLng: 76.9558,
            radiusMeters: 300,
        });
        strict_1.default.equal(outside.geofenceStatus, "outside");
        strict_1.default.equal(outside.isWithinPerimeter, false);
        strict_1.default.ok((outside.distanceMeters || 0) > 1000);
        // Field Force mode exempts branch perimeter
        const field = (0, smart_attendance_engine_service_1.evaluateBranchGeofence)({
            punchLat: 13.0827,
            punchLng: 80.2707,
            branchLat: 11.0168,
            branchLng: 76.9558,
            radiusMeters: 300,
            captureMode: "field_gps",
        });
        strict_1.default.equal(field.geofenceStatus, "field_exempt");
        strict_1.default.equal(field.isWithinPerimeter, true);
    });
    (0, node_test_1.it)("matches baseline selfie signatures and flags spoof/mismatch punches cleanly", () => {
        const enrolledUrl = "face-baseline:emp-01|enrolled";
        const enrolledSig = (0, smart_attendance_engine_service_1.computeDeterministicFaceSignature)(enrolledUrl);
        const exact = (0, smart_attendance_engine_service_1.compareFaceSignatures)({
            enrolledSignature: enrolledSig,
            enrolledPhotoUrl: enrolledUrl,
            liveSelfieUrl: enrolledUrl,
        });
        strict_1.default.equal(exact.faceMatchStatus, "matched");
        strict_1.default.equal(exact.faceMatchScore, 98.4);
        const sameEmp = (0, smart_attendance_engine_service_1.compareFaceSignatures)({
            enrolledSignature: enrolledSig,
            enrolledPhotoUrl: enrolledUrl,
            liveSelfieUrl: "face-baseline:emp-01|live",
        });
        strict_1.default.equal(sameEmp.faceMatchStatus, "matched");
        strict_1.default.ok(sameEmp.faceMatchScore >= 90);
        const mismatch = (0, smart_attendance_engine_service_1.compareFaceSignatures)({
            enrolledSignature: enrolledSig,
            enrolledPhotoUrl: enrolledUrl,
            liveSelfieUrl: "mismatch:other-person",
        });
        strict_1.default.equal(mismatch.faceMatchStatus, "mismatch");
        strict_1.default.ok(mismatch.faceMatchScore < 60);
        const risk = (0, smart_attendance_engine_service_1.evaluateSmartPunchRisk)({
            geofenceStatus: "outside",
            distanceMeters: 1250,
            allowedRadiusMeters: 300,
            faceMatchStatus: mismatch.faceMatchStatus,
            faceMatchScore: mismatch.faceMatchScore,
            livenessPassed: true,
        });
        strict_1.default.equal(risk.verificationStatus, "flagged");
        strict_1.default.equal(risk.flagReasons.length, 2);
    });
    (0, node_test_1.it)("computes multi-waypoint field route distance and deterministic kiosk PIN hashes", () => {
        // ~11.1 km north
        const distKm = (0, smart_attendance_engine_service_1.computeFieldRouteDistanceKm)([
            { lat: 11.0, lng: 76.95 },
            { lat: 11.1, lng: 76.95 },
        ]);
        strict_1.default.ok(distKm > 10.5 && distKm < 11.5);
        strict_1.default.ok((0, smart_attendance_engine_service_1.haversineDistanceMeters)(11.0, 76.95, 11.1, 76.95) > 10500);
        strict_1.default.equal((0, smart_attendance_engine_service_1.hashKioskPin)("4321"), (0, smart_attendance_engine_service_1.hashKioskPin)("4321"));
        strict_1.default.notEqual((0, smart_attendance_engine_service_1.hashKioskPin)("4321"), (0, smart_attendance_engine_service_1.hashKioskPin)("9999"));
    });
});
