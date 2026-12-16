import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { firestore, nextFormattedId } from '../db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-jwt-key';

// Mock OTP storage (in production use Redis or DB with TTL s)
const otpStore = new Map();

// Configure Nodemailer Transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT) || 587,
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.SMTP_USER || process.env.EMAIL_USER,
    pass: process.env.SMTP_PASS || process.env.EMAIL_PASS,
  },
});

export const sendOtp = async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });
  
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  otpStore.set(email, { otp, expiresAt: Date.now() + 10 * 60 * 1000 }); // 10 minutes expiry
  
  console.log(`\n\n=== OTP for ${email} is: ${otp} ===\n\n`);
  
  try {
    const userEmail = process.env.SMTP_USER || process.env.EMAIL_USER;
    
    // Check if SMTP is configured
    if (!userEmail || userEmail === 'your_email@gmail.com') {
      return res.status(500).json({ error: 'Email configuration missing in .env file. Please add your credentials.' });
    }

    await transporter.sendMail({
      from: `"${process.env.SMTP_FROM_NAME || 'HallmarkPro'}" <${process.env.SMTP_FROM || userEmail}>`,
      to: email,
      subject: 'Your OTP Code for HallmarkPro Registration',
      text: `Hello, your OTP code is: ${otp}. It will expire in 10 minutes.`,
      html: `<div style="font-family: sans-serif; padding: 20px;">
              <h2>Welcome to HallmarkPro</h2>
              <p>Your OTP code is: <strong style="font-size: 24px;">${otp}</strong></p>
              <p>This code will expire in 10 minutes.</p>
             </div>`
    });
    console.log(`Email successfully sent to ${email}`);
    
    // Only return success if the email was actually sent
    res.json({ message: 'OTP sent successfully' });
    
  } catch (emailError) {
    console.error('Failed to send OTP via email:', emailError);
    return res.status(500).json({ error: 'Failed to send email. Check your SMTP credentials.' });
  }
};

export const verifyOtp = async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) return res.status(400).json({ error: 'Email and OTP required' });
  
  const record = otpStore.get(email);
  if (!record) return res.status(400).json({ error: 'No OTP requested for this email' });
  if (Date.now() > record.expiresAt) return res.status(400).json({ error: 'OTP has expired' });
  
  if (record.otp === otp) {
    otpStore.delete(email);
    // You could issue a temporary reset token here, but for simplicity we'll just return success
    return res.json({ message: 'OTP verified successfully' });
  } else {
    return res.status(400).json({ error: 'Invalid OTP' });
  }
};

export const resetPassword = async (req, res) => {
  const { email, newPassword } = req.body;
  if (!email || !newPassword) return res.status(400).json({ error: 'Email and new password required' });
  
  try {
    const userSnap = await firestore.collection('users').where('email', '==', email).limit(1).get();
    if (userSnap.empty) return res.status(404).json({ error: 'User not found' });
    
    const pinHash = await bcrypt.hash(newPassword, 10);
    await userSnap.docs[0].ref.update({ pin_hash: pinHash });
    
    res.json({ message: 'Password reset successfully' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const register = async (req, res) => {
  try {
    const { 
      fullName, email, mobile, centreName, 
      bisLicence, address, gstNumber, logoUrl, password 
    } = req.body;
    
    if (!fullName || !email || !mobile || !centreName || !bisLicence || !password) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const existing = await firestore.collection('users').where('email', '==', email).limit(1).get();
    if (!existing.empty) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    const tenantId = await nextFormattedId('tenants', 'UID');
    const now = new Date().toISOString();
    await firestore.collection('tenants').doc(String(tenantId)).set({
      id: tenantId,
      name: centreName,
      bis_licence: bisLicence,
      address: address || '',
      gst_number: gstNumber || '',
      logo_url: logoUrl || '',
      created_at: now,
    });

    const userId = await nextFormattedId('users', 'UID');
    const pinHash = await bcrypt.hash(password, 10);
    await firestore.collection('users').doc(String(userId)).set({
      id: userId,
      tenant_id: tenantId,
      name: fullName,
      role: 'admin',
      pin_hash: pinHash,
      email,
      mobile,
      created_at: now,
    });

    res.status(201).json({ message: 'Registration successful' });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const login = async (req, res) => {
  try {
    const { identifier, password, device_token } = req.body;

    if (!identifier || !password || !device_token) {
      return res.status(400).json({ error: 'Missing required fields (identifier, password, device_token)' });
    }

    // 1. Find user by email, or find tenant by name and look up its user
    let userDoc = null;
    const byEmail = await firestore.collection('users').where('email', '==', identifier).limit(1).get();
    if (!byEmail.empty) {
      userDoc = byEmail.docs[0];
    } else {
      const byTenant = await firestore.collection('tenants').where('name', '==', identifier).limit(1).get();
      if (!byTenant.empty) {
        const tId = byTenant.docs[0].data().id ?? byTenant.docs[0].id;
        const byTenantUser = await firestore.collection('users').where('tenant_id', '==', tId).limit(1).get();
        if (!byTenantUser.empty) {
          userDoc = byTenantUser.docs[0];
        }
      }
    }

    if (!userDoc) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = userDoc.data();
    const tenantSnap = await firestore.collection('tenants').doc(String(user.tenant_id)).get();
    const tenant = tenantSnap.exists ? tenantSnap.data() : {};

    user.tenant_name = tenant.name || '';
    user.bis_licence = tenant.bis_licence || '';
    user.bis_licence_expiry = tenant.bis_licence_expiry || null;
    user.tenant_address = tenant.address || '';
    user.logo_url = tenant.logo_url || '';
    user.gst_number = tenant.gst_number || '';

    // 2. Verify Password (Support both hashed and plain for dummy data)
    let isMatch = false;
    if (user.pin_hash.startsWith('$2a$') || user.pin_hash.startsWith('$2b$')) {
      isMatch = await bcrypt.compare(password, user.pin_hash);
    } else {
      isMatch = (password === user.pin_hash);
    }

    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // 3. Check active devices (Single Device Limit)
    await firestore.collection('devices').doc(String(user.id)).set({
      user_id: user.id,
      device_token,
      last_active: new Date().toISOString(),
    }, { merge: true });

    // 4. Generate JWT
    const token = jwt.sign(
      { 
        userId: user.id, 
        tenantId: user.tenant_id, 
        role: user.role, 
        name: user.name,
        deviceToken: device_token,
        tenant_name: user.tenant_name,
        bis_licence: user.bis_licence,
        bis_licence_expiry: user.bis_licence_expiry,
        tenant_address: user.tenant_address,
        logo_url: user.logo_url,
        gst_number: user.gst_number
      },
      JWT_SECRET,
      { expiresIn: '12h' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        tenant_id: user.tenant_id,
        name: user.name,
        role: user.role,
        tenant_name: user.tenant_name,
        bis_licence: user.bis_licence,
        bis_licence_expiry: user.bis_licence_expiry,
        tenant_address: user.tenant_address,
        logo_url: user.logo_url,
        gst_number: user.gst_number
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const logout = async (req, res) => {
  try {
    const userId = req.user.id;
    await firestore.collection('devices').doc(String(userId)).delete();
    res.json({ message: 'Logout successful' });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getCurrentUser = async (req, res) => {
  res.json({ user: req.user });
};

export const getTenants = async (req, res) => {
  try {
    const snap = await firestore.collection('tenants').orderBy('id').get();
    res.json(snap.docs.map(d => ({ id: d.data().id ?? d.id, name: d.data().name })));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch tenants' });
  }
};

export const updateLicenceExpiry = async (req, res) => {
  try {
    const { expiry_date } = req.body;
    const tenantId = req.user.tenantId;
    if (!expiry_date) {
      return res.status(400).json({ error: 'expiry_date is required' });
    }
    await firestore.collection('tenants').doc(String(tenantId)).update({ bis_licence_expiry: expiry_date });
    res.json({ message: 'Expiry date updated successfully', expiry_date });
  } catch (err) {
    console.error('Failed to update expiry date:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getSettings = async (req, res) => {
  try {
    const userId = req.user.id;
    const tenantId = req.user.tenantId;

    const [userSnap, tenantSnap] = await Promise.all([
      firestore.collection('users').doc(String(userId)).get(),
      firestore.collection('tenants').doc(String(tenantId)).get(),
    ]);

    if (!userSnap.exists || !tenantSnap.exists) {
      return res.status(404).json({ error: 'User/Tenant not found' });
    }

    const u = userSnap.data();
    const t = tenantSnap.data();

    res.json({
      profile: {
        full_name: u.name,
        email: u.email,
        mobile: u.mobile,
        centre_name: t.name,
        bis_licence: t.bis_licence,
        address: t.address,
        gst_number: t.gst_number,
        logo_url: t.logo_url,
        bis_licence_expiry: t.bis_licence_expiry || null,
      },
    });
  } catch (err) {
    console.error('getSettings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateSettings = async (req, res) => {
  try {
    const userId = req.user.id;
    const tenantId = req.user.tenantId;
    const { full_name, email, mobile, centre_name, bis_licence, address, gst_number, logo_url } = req.body;

    const batch = firestore.batch();
    batch.update(firestore.collection('users').doc(String(userId)), {
      name: full_name,
      email,
      mobile,
    });
    batch.update(firestore.collection('tenants').doc(String(tenantId)), {
      name: centre_name,
      bis_licence,
      address: address || '',
      gst_number: gst_number || '',
      logo_url: logo_url || '',
    });
    await batch.commit();

    res.json({ message: 'Settings updated successfully' });
  } catch (err) {
    console.error('updateSettings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
