import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaxSelectorElementComponent, type PaxOccupancy } from './pax-selector';

describe('PaxSelectorElementComponent', () => {
  let fixture: ComponentFixture<PaxSelectorElementComponent>;
  let component: PaxSelectorElementComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaxSelectorElementComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();

    fixture = TestBed.createComponent(PaxSelectorElementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('las edades de adulto y de niño no se solapan: adulto es la siguiente a la última de niño (D-VERT-1)', async () => {
    const pistas = () =>
      [...fixture.nativeElement.querySelectorAll('.pax-selector__row-hint')].map((el: Element) => el.textContent?.trim());

    expect(pistas().slice(0, 2)).toEqual(['18 años o más', '0 a 17 años']);
    expect(component.ageBandLabel(14)).toBe('niño');
    expect(component.ageBandLabel(18)).toBe('adulto');

    fixture.componentRef.setInput('maxChildAge', 11);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(pistas().slice(0, 2)).toEqual(['12 años o más', '0 a 11 años']);
    expect(component.ageBandLabel(11)).toBe('niño');
    expect(component.ageBandLabel(12)).toBe('adulto');
  });

  it('should start with one room, one adult, no children (default case)', () => {
    expect(component).toBeTruthy();
    expect(component.totalRooms()).toBe(1);
    expect(component.totalAdults()).toBe(1);
    expect(component.totalChildren()).toBe(0);
    expect(component.summary()).toBe('1 habitación · 1 adulto · 0 niños');
  });

  it('un initial que llega DESPUÉS de montar se siembra (el asistente de Hoteles manda 2 adultos; 016)', async () => {
    fixture.componentRef.setInput('initial', JSON.stringify({ rooms: [{ adults: 2, childAges: [] }] }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.totalAdults()).toBe(2);
    expect(component.summary()).toBe('1 habitación · 2 adultos · 0 niños');
  });

  it('lo que elige la persona no lo pisa un initial tardío', async () => {
    component.addRoom();
    fixture.componentRef.setInput('initial', JSON.stringify({ rooms: [{ adults: 3, childAges: [] }] }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.totalRooms()).toBe(2);
    expect(component.totalAdults()).toBe(2);
  });

  it('sin «desplegable» queda abierto en línea, como siempre (asistente de hotel)', () => {
    expect(component.panelVisible()).toBe(true);
    expect(fixture.nativeElement.querySelector('.pax-selector__toggle')).toBeNull();
    expect(fixture.nativeElement.querySelector('.pax-selector__rooms')).not.toBeNull();
  });

  it('desplegable: sale cerrado, se abre con el resumen y se cierra con Escape o con un clic fuera (016, I1.b)', () => {
    fixture.componentRef.setInput('desplegable', 'true');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const boton = host.querySelector<HTMLButtonElement>('.pax-selector__toggle')!;

    expect(boton.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.pax-selector__rooms')).toBeNull();

    boton.click();
    fixture.detectChanges();
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('.pax-selector__rooms')).not.toBeNull();

    // Un clic DENTRO (quitar la habitación saca su botón del DOM) no lo cierra.
    component.addRoom();
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('.pax-selector__room-remove')!.click();
    fixture.detectChanges();
    expect(component.abierto()).toBe(true);

    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(component.abierto()).toBe(false);

    boton.click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(component.abierto()).toBe(false);
  });

  it('should add a room and emit the new occupancy (add-room case)', () => {
    const emitted: PaxOccupancy[] = [];
    component.occupancychange.subscribe((value) => emitted.push(value));

    component.addRoom();

    expect(component.totalRooms()).toBe(2);
    expect(component.summary()).toBe('2 habitaciones · 2 adultos · 0 niños');
    expect(emitted.at(-1)?.rooms.length).toBe(2);
    expect(emitted.at(-1)?.rooms[1]).toEqual({ adults: 1, childAges: [] });
  });

  it('should add a child and set its age (add-child-with-age case)', () => {
    const emitted: PaxOccupancy[] = [];
    component.occupancychange.subscribe((value) => emitted.push(value));

    component.addChild(0);
    expect(component.totalChildren()).toBe(1);
    // New children default into the lowest band (infante 0-2).
    expect(component.rooms()[0].childAges).toEqual([0]);
    expect(component.ageBandLabel(0)).toBe('infante');

    const select = document.createElement('select');
    select.innerHTML = '<option value="7">7</option>';
    select.value = '7';
    component.setChildAge(0, 0, { target: select } as unknown as Event);

    expect(component.rooms()[0].childAges).toEqual([7]);
    expect(component.ageBandLabel(7)).toBe('niño');
    expect(emitted.at(-1)?.rooms[0].childAges).toEqual([7]);
  });

  it('should enforce occupancy rules: min 1 adult + max per room (rules-enforced case)', async () => {
    fixture.componentRef.setInput('maxPerRoom', 3);
    fixture.detectChanges();
    await fixture.whenStable();

    // Min 1 adult: cannot remove the only adult.
    expect(component.canRemoveAdult(component.rooms()[0])).toBe(false);
    component.removeAdult(0);
    expect(component.rooms()[0].adults).toBe(1);

    // Fill the room to its max occupancy (1 adult + 2 children = 3).
    component.addChild(0);
    component.addChild(0);
    expect(component.roomGuests(component.rooms()[0])).toBe(3);

    // At capacity: cannot add a third child nor a second adult.
    expect(component.canAddChild(component.rooms()[0])).toBe(false);
    expect(component.canAddAdult(component.rooms()[0])).toBe(false);
    component.addChild(0);
    expect(component.totalChildren()).toBe(2);
  });
});
