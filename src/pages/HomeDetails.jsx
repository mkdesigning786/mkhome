import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getHomeDetails } from '../api/homeDetails';
import { deleteHome, updateHome } from '../api/homes';
import { createHomeUser, deleteHomeUser, updateHomeUser } from '../api/homeUsers';
import { createRoom, deleteRoom, updateRoom } from '../api/rooms';
import { assignDeviceRoom, createDevice, deleteDevice, updateDevice } from '../api/devices';
import { generateDeviceKey } from '../api/deviceControl';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { SkeletonGrid } from '../components/Skeleton';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import ErrorMessage from '../components/ErrorMessage';
import FormModal from '../components/FormModal';
import ConfirmModal from '../components/ConfirmModal';

const TABS = [
  { key: 'overview', label: 'Overview', icon: 'bi-grid-1x2' },
  { key: 'users', label: 'Home Users', icon: 'bi-people' },
  { key: 'rooms', label: 'Rooms', icon: 'bi-door-open' },
  { key: 'devices', label: 'Devices', icon: 'bi-motherboard' },
];

const toOptions = (list) => list.map((r) => ({ value: r, label: r }));
// home-users/create.php accepts admin | member | viewer.
const ADD_ROLE_OPTIONS = toOptions(['admin', 'member', 'viewer']);
// home-users/update.php currently accepts home_admin | member | viewer. "home_admin" is not the
// "admin" role the rest of the API checks, so only member/viewer are offered until update.php is fixed.
const EDIT_ROLE_OPTIONS = toOptions(['member', 'viewer']);
const DEVICE_TYPES = ['light', 'switch', 'fan', 'ac', 'sensor', 'relay_board', 'camera', 'other'].map((t) => ({
  value: t,
  label: t.replace('_', ' '),
}));

// Every action API identifies records by their public ID (ROOM-xxxx, DEVICE-xxxx, USER-xxxx).
const idOf = (x) => x?.public_id ?? x?.id;
const same = (a, b) => a != null && b != null && String(a) === String(b);
// Empty form strings become null so the API can clear a value.
const nullIfEmpty = (v) => (v === '' || v === undefined ? null : v);

function Empty({ icon, text }) {
  return <EmptyState compact icon={icon} text={text} />;
}

export default function HomeDetails() {
  const { homePublicId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  // Everything on this screen comes from ONE list response.
  const [home, setHome] = useState(null);
  const [members, setMembers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [devices, setDevices] = useState([]);
  const [loggedInRole, setLoggedInRole] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // ?tab=rooms|devices|users deep-links from the sidebar.
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTab = searchParams.get('tab');
  const tab = TABS.some((t) => t.key === queryTab) ? queryTab : 'overview';
  const setTab = (key) => setSearchParams(key === 'overview' ? {} : { tab: key }, { replace: true });
  const [modal, setModal] = useState(null); // { type, item }

  // Permission flags come straight from the API; PHP still enforces them.
  const canCreate = permissions?.can_create;
  const canUpdate = permissions?.can_update;
  const canDelete = permissions?.can_delete;

  // Role-based access control
  const isOwner = loggedInRole === 'owner';
  const isAdmin = loggedInRole === 'admin';
  const isViewer = loggedInRole === 'viewer';
  const canManageHome = isOwner; // Only owner can manage home settings
  const canManageUsers = isOwner || isAdmin; // Owner/Admin can manage users
  const canSeeUserActions = canManageUsers;
  const canManageRoomsAndDevices = canCreate && canUpdate; // Admin/Member can manage rooms and devices
  const canRemoveUser = (m) =>
    canDelete && m.role !== 'owner' && (isOwner || (isAdmin && ['member', 'viewer'].includes(m.role)));

  // De-duplicates concurrent loads (e.g. React StrictMode double effects).
  const inflight = useRef(null);

  /** The only function that loads Home Details data. */
  const loadHomeDetails = useCallback(
    async ({ silent = false } = {}) => {
      if (inflight.current) return inflight.current;
      if (!silent) setLoading(true);
      setError('');
      const run = (async () => {
        try {
          const data = await getHomeDetails(homePublicId);
          setHome(data.home);
          setMembers(data.members);
          setRooms(data.rooms);
          setDevices(data.devices);
          setLoggedInRole(data.logged_in_role);
          setPermissions(data.permissions);
        } catch (err) {
          if (silent) toast.error(err.message);
          else setError(err.message);
        } finally {
          setLoading(false);
          inflight.current = null;
        }
      })();
      inflight.current = run;
      return run;
    },
    [homePublicId, toast]
  );

  useEffect(() => {
    loadHomeDetails();
  }, [loadHomeDetails]);

  /** After a successful action: close modal, toast, then refresh via the single list API. */
  const afterAction = async (message) => {
    setModal(null);
    toast.success(message);
    await loadHomeDetails({ silent: true });
  };
  const closeModal = () => setModal(null);

  // ---- lookups built from the single response ----
  // Devices carry room_name from the API; room lookups use public IDs.
  const roomName = (publicId) => rooms.find((r) => same(r.public_id, publicId))?.name;
  // A device must live in a room (the API joins devices to rooms), so no "unassigned" choice.
  const deviceRoomOptions = [{ value: '', label: 'Select a room…' }, ...rooms.map((r) => ({ value: r.public_id, label: r.name }))];
  // rooms.id / devices.room_id are the internal numeric IDs returned by the list API.
  const roomDeviceCount = (r) => r.device_count ?? devices.filter((d) => same(d.room_id, r.id)).length;

  if (loading) return <SkeletonGrid count={4} h={112} />;
  if (error && !home) {
    return (
      <div>
        <Link to="/homes" className="btn btn-sm btn-outline-secondary mb-3"><i className="bi bi-arrow-left me-1" />Homes</Link>
        <ErrorMessage message={error} onRetry={() => loadHomeDetails()} />
      </div>
    );
  }

  // ---------- section renderers ----------
  const overview = (
    <div className="row g-3">
      {[
        ['bi-people', members.length, 'Users', 'purple'],
        ['bi-door-open', rooms.length, 'Rooms', 'blue'],
        ['bi-motherboard', devices.length, 'Devices', ''],
      ].map(([icon, n, label, tone]) => (
        <div className="col-6 col-lg-3" key={label}>
          <StatCard icon={icon} value={n} label={label} tone={tone} />
        </div>
      ))}
      <div className="col-12">
        <div className="mk-panel">
          <h6 className="mk-panel-title">Home details</h6>
          <dl className="mk-dl">
            <dt>Name</dt><dd>{home?.name}</dd>
            <dt>Home ID</dt><dd><code>{home?.public_id || homePublicId}</code></dd>
            {home?.address && (<><dt>Address</dt><dd>{home.address}</dd></>)}
            <dt>Your role</dt><dd><span className="mk-role">{loggedInRole || 'unknown'}</span></dd>
            <dt>Permissions</dt>
            <dd className="d-flex flex-wrap gap-2">
              {[['can_manage', 'Manage'], ['can_create', 'Create'], ['can_update', 'Update'], ['can_delete', 'Delete']].map(([k, l]) => (
                <span key={k} className={`mk-perm ${permissions?.[k] ? 'yes' : ''}`}>
                  <i className={`bi ${permissions?.[k] ? 'bi-check-lg' : 'bi-x-lg'}`} /> {l}
                </span>
              ))}
            </dd>
          </dl>
          {isOwner && (
            <div className="d-flex gap-2">
              {canUpdate && (
                <button className="btn btn-sm btn-outline-info" onClick={() => setModal({ type: 'editHome' })}>
                  <i className="bi bi-pencil me-1" />Edit home
                </button>
              )}
              {canDelete && (
                <button className="btn btn-sm btn-outline-danger" onClick={() => setModal({ type: 'deleteHome' })}>
                  <i className="bi bi-trash me-1" />Delete home
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const usersTab = (
    <Section title="Home users" action={isOwner && canCreate && { label: 'Add user', onClick: () => setModal({ type: 'addUser' }) }}>
      {members.length === 0 ? (
        <Empty icon="bi-people" text="No users have access yet." />
      ) : (
        <Table head={['Name', 'Email', 'Role', 'Status', canSeeUserActions ? '' : null]}>
          {members.map((m) => (
            <tr key={m.membership_id ?? m.email}>
              <td data-label="Name">{m.name || '—'}</td>
              <td data-label="Email">{m.email}</td>
              <td data-label="Role"><span className="mk-role">{m.role}</span></td>
              <td data-label="Status"><StatusBadge status={m.status} /></td>
              {canSeeUserActions && (
                <td className="mk-actions">
                  {isOwner && canUpdate && m.role !== 'owner' && <IconBtn icon="bi-pencil" label="Edit role" onClick={() => setModal({ type: 'editUser', item: m })} />}
                  {canRemoveUser(m) && <IconBtn icon="bi-person-x" danger label="Remove access" onClick={() => setModal({ type: 'deleteUser', item: m })} />}
                </td>
              )}
            </tr>
          ))}
        </Table>
      )}
      {isViewer && <p className="mk-viewer-note"><i className="bi bi-eye" /> Viewer access: read-only</p>}
    </Section>
  );

  const roomsTab = (
    <Section 
      title="Rooms" 
      action={canManageRoomsAndDevices && { label: 'Add room', onClick: () => setModal({ type: 'addRoom' }) }}
    >
      {rooms.length === 0 ? (
        <Empty icon="bi-door-open" text="No rooms yet." />
      ) : (
        <Table head={['Room', 'Location / floor', 'Devices', canManageRoomsAndDevices ? '' : null]}>
          {rooms.map((r) => (
            <tr key={r.public_id ?? r.id}>
              <td data-label="Room">{r.name}</td>
              <td data-label="Location">{r.floor || r.location || '—'}</td>
              <td data-label="Devices">{roomDeviceCount(r)}</td>
              {canManageRoomsAndDevices && (
                <td className="mk-actions">
                  {canUpdate && <IconBtn icon="bi-pencil" label="Edit room" onClick={() => setModal({ type: 'editRoom', item: r })} />}
                  {canDelete && <IconBtn icon="bi-trash" danger label="Delete room" onClick={() => setModal({ type: 'deleteRoom', item: r })} />}
                </td>
              )}
            </tr>
          ))}
        </Table>
      )}
      {isViewer && <p className="mk-viewer-note"><i className="bi bi-eye" /> Viewer access: read-only</p>}
    </Section>
  );

  const devicesTab = (
    <Section
      title="Devices"
      action={canManageRoomsAndDevices && {
        label: 'Add device',
        onClick: () => (rooms.length ? setModal({ type: 'addDevice' }) : toast.error('Create a room first, devices must belong to a room.')),
      }}
    >
      {devices.length === 0 ? (
        <Empty icon="bi-motherboard" text="No devices yet." />
      ) : (
        <Table head={['Device', 'Type', 'Room', 'Status', canManageRoomsAndDevices ? '' : null]}>
          {devices.map((d) => (
            <tr key={d.public_id ?? d.id}>
              <td data-label="Device">{d.name}</td>
              <td data-label="Type">{String(d.device_type ?? '—').replace('_', ' ')}</td>
              <td data-label="Room">{d.room_name || roomName(d.room_public_id) || <span className="text-secondary">Unassigned</span>}</td>
              <td data-label="Status"><StatusBadge status={d.status} /></td>
              {canManageRoomsAndDevices && (
                <td className="mk-actions">
                  {canUpdate && <IconBtn icon="bi-key" label="Device key" onClick={() => setModal({ type: 'deviceKey', item: d })} />}
                  {canUpdate && <IconBtn icon="bi-door-open" label="Assign room" onClick={() => setModal({ type: 'assignRoom', item: d })} />}
                  {canUpdate && <IconBtn icon="bi-pencil" label="Edit device" onClick={() => setModal({ type: 'editDevice', item: d })} />}
                  {canDelete && <IconBtn icon="bi-trash" danger label="Delete device" onClick={() => setModal({ type: 'deleteDevice', item: d })} />}
                </td>
              )}
            </tr>
          ))}
        </Table>
      )}
      {isViewer && <p className="mk-viewer-note"><i className="bi bi-eye" /> Viewer access: read-only</p>}
    </Section>
  );

  // ---------- modal definitions ----------
  const homeFields = [
    { name: 'name', label: 'Home name', required: true },
    { name: 'address', label: 'Address / location' },
  ];
  const roomFields = [{ name: 'name', label: 'Room name', required: true }];
  // Keeps an existing device_type selectable even if it is not in the default list.
  const deviceFieldsFor = (currentType) => [
    { name: 'name', label: 'Device name', required: true },
    {
      name: 'device_type',
      label: 'Device type',
      type: 'select',
      required: true,
      options: DEVICE_TYPES.some((t) => t.value === currentType) || !currentType
        ? DEVICE_TYPES
        : [...DEVICE_TYPES, { value: currentType, label: currentType }],
    },
    { name: 'room_public_id', label: 'Room', type: 'select', options: deviceRoomOptions, required: true },
  ];
  const renderModal = () => {
    if (!modal) return null;
    const { type, item } = modal;
    const hid = homePublicId;
    switch (type) {
      case 'editHome':
        return <FormModal title="Edit home" fields={homeFields} initial={home} onClose={closeModal}
          onSubmit={async (v) => { await updateHome(hid, v); await afterAction('Home updated.'); }} />;
      case 'deleteHome':
        return <ConfirmModal title="Delete home" message={`Delete "${home?.name}"? All rooms and devices will be removed.`} onClose={closeModal}
          onConfirm={async () => { await deleteHome(hid); toast.success('Home deleted.'); navigate('/homes', { replace: true }); }} />;

      case 'addUser':
        return <FormModal title="Add user access" submitLabel="Add user" onClose={closeModal} initial={{ role: 'member' }}
          fields={[
            { name: 'email', label: 'User email', type: 'email', required: true },
            { name: 'name', label: 'Full name', help: 'Only needed if this email has no MK account yet.' },
            { name: 'password', label: 'Password', type: 'password', help: 'Only needed for a new account (minimum 8 characters).' },
            { name: 'role', label: 'Role', type: 'select', options: ADD_ROLE_OPTIONS, required: true },
          ]}
          onSubmit={async (v) => { await createHomeUser(hid, v); await afterAction('User access added.'); }} />;
      case 'editUser':
        return <FormModal title={`Edit role · ${item.name || item.email}`} onClose={closeModal} initial={{ role: item.role }}
          fields={[{ name: 'role', label: 'Role', type: 'select', options: EDIT_ROLE_OPTIONS, required: true }]}
          onSubmit={async (v) => { await updateHomeUser(hid, item.user_public_id, v); await afterAction('User role updated.'); }} />;
      case 'deleteUser':
        return <ConfirmModal title="Remove access" confirmLabel="Remove" message={`Remove ${item.name || item.email} from this home?`} onClose={closeModal}
          onConfirm={async () => { await deleteHomeUser(hid, item.user_public_id); await afterAction('User access removed.'); }} />;

      case 'addRoom':
        return <FormModal title="Add room" submitLabel="Create room" fields={roomFields} onClose={closeModal}
          onSubmit={async (v) => { await createRoom(hid, v); await afterAction('Room created.'); }} />;
      case 'editRoom':
        return <FormModal title="Edit room" fields={roomFields} initial={item} onClose={closeModal}
          onSubmit={async (v) => { await updateRoom(hid, idOf(item), v); await afterAction('Room updated.'); }} />;
      case 'deleteRoom':
        return <ConfirmModal title="Delete room" message={`Delete room "${item.name}"? Devices inside it may be removed as well.`} onClose={closeModal}
          onConfirm={async () => { await deleteRoom(hid, idOf(item)); await afterAction('Room deleted.'); }} />;

      case 'addDevice':
        return <FormModal title="Add device" submitLabel="Create device" fields={deviceFieldsFor()} initial={{ device_type: 'switch' }} onClose={closeModal}
          onSubmit={async (v) => { await createDevice(hid, v); await afterAction('Device created.'); }} />;
      case 'editDevice':
        return <FormModal title="Edit device" fields={deviceFieldsFor(item.device_type)} onClose={closeModal} initial={item}
          onSubmit={async (v) => { await updateDevice(hid, item.public_id, v); await afterAction('Device updated.'); }} />;
      case 'assignRoom':
        return <FormModal title={`Assign room · ${item.name}`} submitLabel="Assign" onClose={closeModal} initial={{ room_public_id: item.room_public_id ?? '' }}
          fields={[{ name: 'room_public_id', label: 'Room', type: 'select', options: deviceRoomOptions, required: true }]}
          onSubmit={async (v) => { await assignDeviceRoom(hid, item, v.room_public_id); await afterAction('Device room updated.'); }} />;
      case 'deviceKey':
        return <ConfirmModal title={`Device key · ${item.name}`} danger={false} confirmLabel="Generate key"
          message="Generate a new secret key for this device. Any key it already uses will stop working. The new key is shown once."
          onClose={closeModal}
          onConfirm={async () => {
            const res = await generateDeviceKey(hid, item.public_id);
            setModal({ type: 'showKey', item, key: res.device_key });
          }} />;
      case 'showKey':
        return <KeyModal device={modal.item} deviceKey={modal.key} onClose={closeModal} />;
      case 'deleteDevice':
        return <ConfirmModal title="Delete device" message={`Delete device "${item.name}"?`} onClose={closeModal}
          onConfirm={async () => { await deleteDevice(hid, idOf(item)); await afterAction('Device deleted.'); }} />;
      default:
        return null;
    }
  };

  return (
    <div>
      <PageHeader
        title={home?.name || homePublicId}
        back={{ to: '/homes', label: 'My Homes' }}
        meta={
          <div className="mt-1">
            <code>{home?.public_id || homePublicId}</code>
            {loggedInRole && <span className="mk-role ms-2">{loggedInRole}</span>}
          </div>
        }
      >
        <Link to={`/homes/${homePublicId}/control`} className="btn btn-info">
          <i className="bi bi-lightning-charge me-2" />Remote control
        </Link>
        <button className="btn btn-outline-info" onClick={() => loadHomeDetails({ silent: true })}>
          <i className="bi bi-arrow-clockwise me-2" />Refresh
        </button>
      </PageHeader>

      <ErrorMessage message={error} onRetry={() => loadHomeDetails({ silent: true })} className="mb-3" />

      <ul className="mk-tabs" role="tablist">
        {TABS.map((t) => (
          <li key={t.key}>
            <button type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
              <i className={`bi ${t.icon}`} /> <span>{t.label}</span>
            </button>
          </li>
        ))}
      </ul>

      {tab === 'overview' && overview}
      {tab === 'users' && usersTab}
      {tab === 'rooms' && roomsTab}
      {tab === 'devices' && devicesTab}

      {renderModal()}
    </div>
  );
}

// ---------- small presentational helpers ----------
function Section({ title, action, children }) {
  return (
    <div className="mk-panel">
      <div className="d-flex align-items-center justify-content-between mb-3">
        <h6 className="mk-panel-title mb-0">{title}</h6>
        {action && (
          <button className="btn btn-sm btn-info" onClick={action.onClick}>
            <i className="bi bi-plus-lg me-1" />{action.label}
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function Table({ head, children }) {
  return (
    <div className="mk-table-wrap">
      <table className="table mk-table align-middle mb-0">
        <thead>
          <tr>{head.filter((h) => h !== null).map((h, i) => <th key={i}>{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

// Shows a freshly generated device key once, with a copy button.
function KeyModal({ device, deviceKey, onClose }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(deviceKey);
      setCopied(true);
    } catch {
      setCopied(false); // clipboard blocked: the key is still selectable on screen
    }
  };
  return (
    <Modal title={`Device key · ${device.name}`} onClose={onClose}
      footer={<button type="button" className="btn btn-info" onClick={onClose}>Done</button>}>
      <p className="text-secondary">Copy this key into the device firmware now. It will not be shown again.</p>
      <label className="form-label">Device ID</label>
      <div className="mk-key-box mb-3"><code>{device.public_id}</code></div>
      <label className="form-label">Device key</label>
      <div className="mk-key-box">
        <code>{deviceKey}</code>
        <button type="button" className="btn btn-outline-info" onClick={copy}>
          <i className={`bi ${copied ? 'bi-check-lg' : 'bi-clipboard'}`} />
        </button>
      </div>
    </Modal>
  );
}

function IconBtn({ icon, label, onClick, danger = false }) {
  return (
    <button type="button" className={`mk-row-btn ${danger ? 'danger' : ''}`} onClick={onClick} title={label} aria-label={label}>
      <i className={`bi ${icon}`} />
    </button>
  );
}
