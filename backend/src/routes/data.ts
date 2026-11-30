import { Router } from 'express';
import { prisma } from '../db.js';
import { buildIcsCalendarEvent, normalizePhoneStorage } from '../agent/executor.js';

export const dataRouter = Router();

dataRouter.get('/contacts', async (_req, res) => {
  try {
    const contacts = await prisma.contact.findMany({ orderBy: { name: 'asc' } });
    res.json(contacts);
  } catch (err) {
    console.error('GET /contacts error:', err);
    res.status(500).json({ error: 'Failed to fetch contacts.' });
  }
});

dataRouter.post('/contacts', async (req, res) => {
  try {
    const { name, phone, upiId, relation } = req.body as {
      name?: string;
      phone?: string;
      upiId?: string;
      relation?: string;
    };

    if (!name?.trim() || !phone?.trim()) {
      res.status(400).json({ error: 'Contact name and phone number are required.' });
      return;
    }

    const cleanName = name.trim();
    const cleanPhone = normalizePhoneStorage(phone.trim());
    if (!cleanPhone) {
      res.status(400).json({ error: 'Please enter a valid 10-digit mobile number (e.g., 9840011223).' });
      return;
    }
    const cleanRelation = relation?.trim() || 'Family';
    const cleanUpi =
      upiId?.trim() || `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}@okaxis`;

    const contact = await prisma.contact.upsert({
      where: { name: cleanName },
      update: { phone: cleanPhone, upiId: cleanUpi, relation: cleanRelation },
      create: {
        name: cleanName,
        phone: cleanPhone,
        upiId: cleanUpi,
        relation: cleanRelation,
      },
    });

    res.status(201).json(contact);
  } catch (err) {
    console.error('POST /contacts error:', err);
    res.status(500).json({ error: 'Failed to save contact.' });
  }
});

dataRouter.put('/contacts/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid contact ID.' });
      return;
    }

    const { name, phone, upiId, relation } = req.body as {
      name?: string;
      phone?: string;
      upiId?: string;
      relation?: string;
    };

    if (!name?.trim() || !phone?.trim()) {
      res.status(400).json({ error: 'Contact name and phone number are required.' });
      return;
    }

    const cleanName = name.trim();
    const cleanPhone = normalizePhoneStorage(phone.trim());
    if (!cleanPhone) {
      res.status(400).json({ error: 'Please enter a valid 10-digit mobile number (e.g., 9840011223).' });
      return;
    }
    const cleanRelation = relation?.trim() || 'Family';
    const cleanUpi =
      upiId?.trim() || `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}@okaxis`;

    const updated = await prisma.contact.update({
      where: { id },
      data: {
        name: cleanName,
        phone: cleanPhone,
        upiId: cleanUpi,
        relation: cleanRelation,
      },
    });

    res.json(updated);
  } catch (err) {
    console.error('PUT /contacts error:', err);
    res.status(500).json({ error: 'Failed to update contact.' });
  }
});

dataRouter.delete('/contacts/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid contact ID.' });
      return;
    }
    await prisma.contact.delete({ where: { id } });
    res.json({ deleted: true, id });
  } catch (err) {
    console.error('DELETE /contacts error:', err);
    res.status(500).json({ error: 'Failed to delete contact.' });
  }
});

dataRouter.get('/transactions', async (_req, res) => {
  try {
    const transactions = await prisma.transaction.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json(transactions);
  } catch (err) {
    console.error('GET /transactions error:', err);
    res.status(500).json({ error: 'Failed to fetch actions.' });
  }
});

dataRouter.get('/reminders', async (_req, res) => {
  try {
    const reminders = await prisma.reminder.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
    res.json(reminders);
  } catch (err) {
    console.error('GET /reminders error:', err);
    res.status(500).json({ error: 'Failed to fetch reminders.' });
  }
});

dataRouter.patch('/reminders/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body as { status?: 'PENDING' | 'DONE' };
    if (!Number.isInteger(id) || (status !== 'PENDING' && status !== 'DONE')) {
      res.status(400).json({ error: 'Invalid reminder update.' });
      return;
    }
    const updated = await prisma.reminder.update({
      where: { id },
      data: { status },
    });
    res.json(updated);
  } catch (err) {
    console.error('PATCH /reminders error:', err);
    res.status(500).json({ error: 'Failed to update reminder.' });
  }
});

dataRouter.get('/reminders/:id/ics', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const reminder = await prisma.reminder.findUnique({ where: { id } });
    if (!reminder) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }

    const ics = buildIcsCalendarEvent(reminder);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rasagulla-reminder-${reminder.id}.ics"`);
    res.send(ics);
  } catch (err) {
    console.error('GET /reminders/:id/ics error:', err);
    res.status(500).json({ error: 'Failed to generate calendar file.' });
  }
});

dataRouter.get('/logs', async (_req, res) => {
  try {
    const logs = await prisma.executionLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json(logs);
  } catch (err) {
    console.error('GET /logs error:', err);
    res.status(500).json({ error: 'Failed to fetch execution logs.' });
  }
});
